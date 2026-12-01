import dns from 'node:dns/promises';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  analyzeHtmlDocument,
  analyzeLlmsTxt,
  analyzeSitemapXml,
  createEmptyHtmlAnalysis,
  detectPageHtmlUnavailable,
} from './src/shared/htmlAnalyzer.ts';
import { BOT_DETAILED_GUIDES } from './src/shared/botGuides.ts';
import { analyzeRobotsTxt } from './src/shared/robotsParser.ts';
import type { InspectionReport, RedirectHop } from './src/shared/types.ts';
import {
  isBlockedIpAddress,
  normalizeAndValidateInputUrl,
} from './src/shared/urlSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const USER_AGENT =
  'Mozilla/5.0 (compatible; CrawlLensInspector/1.0; +https://crawllens.local/bot-info)';
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 8500;
const MAX_HTML_BYTES = 1_500_000;
const MAX_TEXT_BYTES = 256_000;

// In-memory per-IP rate limiter (25 requests / 60s) with periodic pruning
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 25;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  if (rateBuckets.size > 500) {
    for (const [key, val] of rateBuckets.entries()) {
      if (now > val.resetAt) rateBuckets.delete(key);
    }
  }
  const entry = rateBuckets.get(clientKey);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(clientKey, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

async function assertPublicDnsResolution(urlStr: string): Promise<void> {
  const parsed = new URL(urlStr);
  const host = parsed.hostname.replace(/^\[|\]$/g, '');

  if (isBlockedIpAddress(host)) {
    throw new Error('プライベートIPやローカルアドレスは安全のため診断できません。');
  }

  let addresses: { address: string }[];
  try {
    addresses = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error(`ドメイン「${host}」の名前解決（DNS）に失敗しました。URLをご確認ください。`);
  }

  if (!addresses || addresses.length === 0) {
    throw new Error(`ドメイン「${host}」の接続先が見つかりませんでした。`);
  }

  for (const record of addresses) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error(
        '指定されたドメインは内部ネットワークを指しているため安全のため診断を中断しました。'
      );
    }
  }
}

function headersToLowerMap(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((v, k) => {
    result[k.toLowerCase()] = v;
  });
  return result;
}

function decodeResponseBytes(bytes: Uint8Array, contentType: string): string {
  const charsetMatch = contentType.match(/charset\s*=\s*["']?([^;"'\s]+)/i);
  const declared = charsetMatch?.[1]?.trim().toLowerCase();
  if (declared && declared !== 'utf-8' && declared !== 'utf8') {
    try {
      return new TextDecoder(declared, { fatal: false }).decode(bytes);
    } catch {
      // Unsupported charset falls back cleanly to UTF-8
    }
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

async function readBodyLimited(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      const remaining = maxBytes - total;
      if (remaining <= 0) {
        await reader.cancel().catch(() => {});
        break;
      }
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return decodeResponseBytes(combined, response.headers.get('content-type') ?? '');
}

interface SafeFetchResult {
  finalUrl: string;
  status: number;
  redirectCount: number;
  redirectChain: RedirectHop[];
  elapsedMs: number;
  headers: Record<string, string>;
  body: string;
}

async function safeFetchPublicUrl(
  initialUrl: string,
  maxBytes: number,
  acceptHeader: string
): Promise<SafeFetchResult> {
  let currentUrl = initialUrl;
  let redirectCount = 0;
  const redirectChain: RedirectHop[] = [];
  const startedAt = Date.now();

  while (redirectCount <= MAX_REDIRECTS) {
    const validated = normalizeAndValidateInputUrl(currentUrl);
    if (!validated.ok || !validated.normalizedUrl) {
      throw new Error(validated.error ?? '安全でないリダイレクト先が検出されました。');
    }
    currentUrl = validated.normalizedUrl;
    await assertPublicDnsResolution(currentUrl);

    const response = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent': USER_AGENT,
        Accept: acceptHeader,
        'Accept-Language': 'ja,en;q=0.8',
      },
    });

    redirectChain.push({ url: currentUrl, status: response.status });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        const body = await readBodyLimited(response, maxBytes);
        return {
          finalUrl: currentUrl,
          status: response.status,
          redirectCount,
          redirectChain,
          elapsedMs: Date.now() - startedAt,
          headers: headersToLowerMap(response.headers),
          body,
        };
      }
      if (redirectCount === MAX_REDIRECTS) {
        throw new Error('リダイレクト回数が上限（5回）を超えました。');
      }
      try {
        currentUrl = new URL(location, currentUrl).toString();
      } catch {
        throw new Error('不正なリダイレクトURLが返されました。');
      }
      redirectCount += 1;
      continue;
    }

    const body = await readBodyLimited(response, maxBytes);

    return {
      finalUrl: currentUrl,
      status: response.status,
      redirectCount,
      redirectChain,
      elapsedMs: Date.now() - startedAt,
      headers: headersToLowerMap(response.headers),
      body,
    };
  }

  throw new Error('リダイレクト回数が上限を超えました。');
}

async function safeFetchOptionalAsset(url: string): Promise<{
  found: boolean;
  status: number | null;
  contentType: string;
  body: string;
  error: string | null;
}> {
  try {
    const res = await safeFetchPublicUrl(
      url,
      MAX_TEXT_BYTES,
      'text/plain, application/xml, text/xml, */*;q=0.5'
    );
    return {
      found: res.status >= 200 && res.status < 300,
      status: res.status,
      contentType: res.headers['content-type'] ?? '',
      body: res.body,
      error: null,
    };
  } catch (err) {
    return {
      found: false,
      status: null,
      contentType: '',
      body: '',
      error: err instanceof Error ? err.message : '取得失敗',
    };
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const resolvePublicOrigin = (req: express.Request): string => {
    const envUrl = process.env.APP_URL?.trim();
    if (envUrl && /^https?:\/\//i.test(envUrl)) {
      return envUrl.replace(/\/+$/, '');
    }
    const proto = req.protocol === 'http' ? 'http' : 'https';
    const rawHost = (req.get('host') || '').trim();
    const safeHost = /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost) ? rawHost : 'localhost:3000';
    return `${proto}://${safeHost}`;
  };

  app.get('/robots.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
    const content = [
      '# CrawlLens — SEO & AI Crawler Technical Inspector',
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: OAI-SearchBot',
      'Allow: /',
      '',
      'User-agent: PerplexityBot',
      'Allow: /',
      '',
      'User-agent: Claude-SearchBot',
      'Allow: /',
      '',
      'User-agent: ChatGPT-User',
      'Allow: /',
      '',
      'User-agent: Claude-User',
      'Allow: /',
      '',
      'User-agent: Perplexity-User',
      'Allow: /',
      '',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ].join('\n');
    res.type('text/plain; charset=utf-8').send(content);
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolvePublicOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    const botUrls = BOT_DETAILED_GUIDES.map(
      (guide) =>
        [
          '  <url>',
          `    <loc>${origin}/?bot=${encodeURIComponent(guide.slug)}</loc>`,
          `    <lastmod>${today}</lastmod>`,
          '    <changefreq>monthly</changefreq>',
          '    <priority>0.7</priority>',
          '  </url>',
        ].join('\n')
    );
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      '  <url>',
      `    <loc>${origin}/</loc>`,
      `    <lastmod>${today}</lastmod>`,
      '    <changefreq>weekly</changefreq>',
      '    <priority>1.0</priority>',
      '  </url>',
      ...botUrls,
      '</urlset>',
      '',
    ].join('\n');
    res.type('application/xml; charset=utf-8').send(xml);
  });

  app.get('/llms.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
    const botLines = BOT_DETAILED_GUIDES.map(
      (guide) =>
        `- [${guide.userAgent} 解説](${origin}/?bot=${encodeURIComponent(guide.slug)}): ${guide.oneLineSummary}`
    );
    const md = [
      '# CrawlLens — 無料SEO・AI検索クローラー技術チェッカー',
      '',
      '> 登録不要・サーバー非保存で、公開URLまたは貼り付けHTMLから「従来SEOの基礎」「主要13種の検索・AIボット巡回可否（robots.txt）」「JavaScriptなしの初期HTML本文」「構造化データ（JSON-LD）」「llms.txt」「sitemap.xml」を事実ベースで検証できる無料Webツールです。',
      '',
      '## 主要ページ',
      `- [CrawlLens トップ・URL診断](${origin}/): URL入力またはHTML貼り付けによる即時技術診断・修正コード生成・印刷/PDF出力`,
      '',
      '## 監視ボット13種の個別解説ページ',
      ...botLines,
      '',
      '## 検証ポリシー',
      '- 公開されているHTML・robots.txt・llms.txt・sitemap.xmlの客観的な事実のみを解析して表示します。',
      '- 入力URLや診断結果をサーバーへ保存しません（履歴はブラウザ内のみ保存）。',
      '- 検索順位やAI回答への引用を保証するものではありません。',
      '',
    ].join('\n');
    res.type('text/plain; charset=utf-8').send(md);
  });

  app.post('/api/inspect', express.json({ limit: '16kb' }), async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: '短時間にリクエストが集中しました。1分ほどおいて再度お試しください。',
      });
      return;
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const validation = normalizeAndValidateInputUrl(rawUrl);
    if (!validation.ok || !validation.normalizedUrl) {
      res.status(400).json({ error: validation.error ?? '有効なURLを入力してください。' });
      return;
    }

    try {
      const pageFetch = await safeFetchPublicUrl(
        validation.normalizedUrl,
        MAX_HTML_BYTES,
        'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      );

      const finalParsed = new URL(pageFetch.finalUrl);
      const origin = finalParsed.origin;
      const targetPath = `${finalParsed.pathname}${finalParsed.search}`;

      const robotsUrl = `${origin}/robots.txt`;
      const llmsUrl = `${origin}/llms.txt`;
      const llmsFullUrl = `${origin}/llms-full.txt`;

      const [robotsRes, llmsRes, llmsFullRes] = await Promise.all([
        safeFetchOptionalAsset(robotsUrl),
        safeFetchOptionalAsset(llmsUrl),
        safeFetchOptionalAsset(llmsFullUrl),
      ]);

      const robotsIsHtmlFallback =
        robotsRes.found &&
        (robotsRes.contentType.toLowerCase().includes('text/html') ||
          /^(?:<!doctype html|<html[\s>])/i.test(robotsRes.body.trim()));

      const robots = analyzeRobotsTxt({
        robotsUrl,
        found: robotsRes.found && !robotsIsHtmlFallback,
        httpStatus: robotsRes.status,
        error: robotsIsHtmlFallback
          ? 'robots.txt のURLからHTMLが返されたため、巡回ルールを確認できませんでした。'
          : robotsRes.error,
        rawText: robotsIsHtmlFallback ? '' : robotsRes.body,
        targetPath,
      });

      const llmsFullTrimmed = llmsFullRes.body.trim();
      const llmsFullIsHtmlFallback =
        llmsFullRes.contentType.toLowerCase().includes('text/html') ||
        /^<!doctype html/i.test(llmsFullTrimmed) ||
        /^<html[\s>]/i.test(llmsFullTrimmed);

      const llmsTxt = analyzeLlmsTxt({
        url: llmsUrl,
        found: llmsRes.found,
        httpStatus: llmsRes.status,
        contentType: llmsRes.contentType,
        rawText: llmsRes.body,
        fullTxtFound: llmsFullRes.found && !llmsFullIsHtmlFallback,
      });

      const sitemapSource: 'robots.txt' | 'default-path' =
        robots.sitemaps.length > 0 ? 'robots.txt' : 'default-path';
      const sitemapCandidateUrl = robots.sitemaps[0] ?? `${origin}/sitemap.xml`;
      const sitemapRes = await safeFetchOptionalAsset(sitemapCandidateUrl);
      const sitemap = analyzeSitemapXml({
        url: sitemapCandidateUrl,
        found: sitemapRes.found,
        httpStatus: sitemapRes.status,
        rawText: sitemapRes.body,
        source: sitemapSource,
      });

      const pageContentType = pageFetch.headers['content-type'] ?? '';
      const availability = detectPageHtmlUnavailable({
        httpStatus: pageFetch.status,
        contentType: pageContentType,
        html: pageFetch.body,
        headers: pageFetch.headers,
      });

      const htmlResult = availability.unavailable
        ? createEmptyHtmlAnalysis()
        : analyzeHtmlDocument({
            html: pageFetch.body,
            finalUrl: pageFetch.finalUrl,
            xRobotsTag: pageFetch.headers['x-robots-tag'] ?? null,
          });

      const report: InspectionReport = {
        id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        inspectedAt: new Date().toISOString(),
        inputUrl: rawUrl.trim(),
        finalUrl: pageFetch.finalUrl,
        origin,
        httpStatus: pageFetch.status,
        redirectCount: pageFetch.redirectCount,
        redirectChain: pageFetch.redirectChain,
        responseTimeMs: pageFetch.elapsedMs,
        contentType: pageContentType || 'unknown',
        wafBlocked: availability.wafBlocked,
        wafNotice: availability.wafNotice,
        htmlUnavailable: availability.unavailable,
        htmlUnavailableReason: availability.reason,
        meta: htmlResult.meta,
        seoChecks: htmlResult.seoChecks,
        seoSummary: htmlResult.seoSummary,
        robots,
        llmsTxt,
        sitemap,
        rawText: htmlResult.rawText,
        jsonLd: htmlResult.jsonLd,
      };

      res.json({ report });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === 'TimeoutError'
            ? '対象サイトからの応答がタイムアウトしました（8.5秒以内）。サイトが混雑しているか接続制限がある可能性があります。'
            : err.message
          : 'URLの取得中に予期しないエラーが発生しました。';
      res.status(422).json({ error: message });
    }
  });

  app.post('/api/inspect-manual', express.json({ limit: '2mb' }), (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: '短時間にリクエストが集中しました。1分ほどおいて再度お試しください。',
      });
      return;
    }

    const rawHtml = typeof req.body?.html === 'string' ? req.body.html : '';
    const rawRobots = typeof req.body?.robotsTxt === 'string' ? req.body.robotsTxt : '';
    const rawLlms = typeof req.body?.llmsTxt === 'string' ? req.body.llmsTxt : '';
    const rawTargetUrl =
      typeof req.body?.targetUrl === 'string' ? req.body.targetUrl.trim() : '';

    if (!rawHtml.trim() && !rawRobots.trim() && !rawLlms.trim()) {
      res.status(400).json({
        error: 'HTMLソース・robots.txt・llms.txt のいずれか1つ以上を貼り付けてください。',
      });
      return;
    }

    if (Buffer.byteLength(rawHtml, 'utf8') > MAX_HTML_BYTES) {
      res.status(400).json({
        error: '貼り付けられたHTMLサイズが大きすぎます（1.5MB以内にしてください）。',
      });
      return;
    }
    if (
      Buffer.byteLength(rawRobots, 'utf8') > MAX_TEXT_BYTES ||
      Buffer.byteLength(rawLlms, 'utf8') > MAX_TEXT_BYTES
    ) {
      res.status(400).json({
        error: 'robots.txt / llms.txt のテキストサイズが大きすぎます（256KB以内にしてください）。',
      });
      return;
    }

    let parsedUrl: URL;
    try {
      const candidate = rawTargetUrl
        ? /^https?:\/\//i.test(rawTargetUrl)
          ? rawTargetUrl
          : `https://${rawTargetUrl}`
        : 'https://staging.example.com/';
      parsedUrl = new URL(candidate);
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        throw new Error('invalid protocol');
      }
    } catch {
      res.status(400).json({
        error: '想定URLの形式が正しくありません（例: https://example.com/page）。',
      });
      return;
    }

    const finalUrl = parsedUrl.toString();
    const origin = parsedUrl.origin;
    const targetPath = `${parsedUrl.pathname}${parsedUrl.search}`;

    const hasHtml = rawHtml.trim().length > 0;
    const hasRobots = rawRobots.trim().length > 0;
    const hasLlms = rawLlms.trim().length > 0;

    const robots = analyzeRobotsTxt({
      robotsUrl: `${origin}/robots.txt`,
      found: hasRobots,
      httpStatus: hasRobots ? 200 : null,
      error: hasRobots
        ? null
        : 'robots.txt は未入力です（貼り付けると13種のボット可否を判定できます）。',
      rawText: rawRobots,
      targetPath,
    });

    const llmsTxt = analyzeLlmsTxt({
      url: `${origin}/llms.txt`,
      found: hasLlms,
      httpStatus: hasLlms ? 200 : null,
      contentType: 'text/plain; charset=utf-8',
      rawText: rawLlms,
      fullTxtFound: false,
    });

    const sitemap = {
      url: robots.sitemaps[0] ?? `${origin}/sitemap.xml`,
      found: false,
      httpStatus: null,
      isXml: false,
      urlEntryCount: 0,
      source: (robots.sitemaps.length > 0 ? 'robots.txt' : 'default-path') as
        | 'robots.txt'
        | 'default-path',
    };

    const htmlResult = hasHtml
      ? analyzeHtmlDocument({
          html: rawHtml,
          finalUrl,
          xRobotsTag: null,
        })
      : createEmptyHtmlAnalysis();

    const report: InspectionReport = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      isManual: true,
      inspectedAt: new Date().toISOString(),
      inputUrl: finalUrl,
      finalUrl,
      origin,
      httpStatus: 200,
      redirectCount: 0,
      responseTimeMs: 0,
      contentType: hasHtml ? 'text/html (貼り付け検証)' : 'text/plain (貼り付け検証)',
      wafBlocked: false,
      wafNotice: null,
      htmlUnavailable: !hasHtml,
      htmlUnavailableReason: hasHtml
        ? null
        : 'HTMLソースが未入力のため、robots.txt / llms.txt のみ検証しました。',
      meta: htmlResult.meta,
      seoChecks: htmlResult.seoChecks,
      seoSummary: htmlResult.seoSummary,
      robots,
      llmsTxt,
      sitemap,
      rawText: htmlResult.rawText,
      jsonLd: htmlResult.jsonLd,
    };

    res.json({ report });
  });

  // Ensure malformed JSON or oversized payloads on /api/* always return clean JSON instead of HTML
  app.use(
    '/api',
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!err) {
        next();
        return;
      }
      const typed = err as { status?: number; type?: string };
      if (typed.type === 'entity.too.large' || typed.status === 413) {
        res.status(413).json({
          error: '送信データが大きすぎます。HTMLは1.5MB以内にしてください。',
        });
        return;
      }
      if (typed.type === 'entity.parse.failed' || typed.status === 400) {
        res.status(400).json({
          error: 'リクエスト形式（JSON）が正しくありません。',
        });
        return;
      }
      res.status(500).json({
        error: 'サーバー処理中に予期しないエラーが発生しました。',
      });
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`CrawlLens server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
