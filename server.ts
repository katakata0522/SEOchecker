import { ANALYSIS_VERSION } from './src/shared/reportVersion.ts';
import dns from 'node:dns/promises';
import express from 'express';
import { readFile } from 'node:fs/promises';
import { renderPublicPage } from './src/shared/publicPage.ts';
import { assetState } from './src/shared/assetStatus.ts';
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
import type { InspectionReport, RedirectHop, LlmsTxtAnalysis, SitemapAnalysis } from './src/shared/types.ts';
import {
  isBlockedIpAddress,
  normalizeAndValidateInputUrl,
} from './src/shared/urlSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const USER_AGENT =
  'CrawlLensInspector/1.0';
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 8500;
const MAX_HTML_BYTES = 1_500_000;
const MAX_TEXT_BYTES = 256_000;
const MAX_ROBOTS_BYTES = 500 * 1024;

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

async function readBodyLimited(response: Response, maxBytes: number): Promise<{ body: string; truncated: boolean }> {
  if (!response.body) return { body: '', truncated: false };
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      const remaining = maxBytes - total;
      if (remaining <= 0) {
        truncated = true;
        void reader.cancel().catch(() => {});
        break;
      }
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        truncated = true;
        void reader.cancel().catch(() => {});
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
  return { body: decodeResponseBytes(combined, response.headers.get('content-type') ?? ''), truncated };
}

interface SafeFetchResult {
  finalUrl: string;
  status: number;
  redirectCount: number;
  redirectChain: RedirectHop[];
  elapsedMs: number;
  headers: Record<string, string>;
  body: string;
  truncated: boolean;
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
          ...body,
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
      ...body,
    };
  }

  throw new Error('リダイレクト回数が上限を超えました。');
}

async function safeFetchOptionalAsset(url: string, limit = MAX_TEXT_BYTES): Promise<{
  found: boolean;
  status: number | null;
  contentType: string;
  truncated: boolean;
  body: string;
  error: string | null;
}> {
  try {
    const res = await safeFetchPublicUrl(
      url,
      limit,
      'text/plain, application/xml, text/xml, */*;q=0.5'
    );
    return {
      found: res.status >= 200 && res.status < 300,
      status: res.status,
      contentType: res.headers['content-type'] ?? '',
      truncated: res.truncated,
      body: res.body,
      error: null,
    };
  } catch (err) {
    return {
      found: false,
      status: null,
      contentType: '',
      truncated: false,
      body: '',
      error: err instanceof Error ? err.message : '取得失敗',
    };
  }
}

async function inspectLlms(page: URL): Promise<LlmsTxtAnalysis> {
  const dir = new URL('.', page);
  const candidates = new Set<string>();
  // Inspect the nearest directories and the root. Do not infer site-wide absence.
  for (let depth = 0; depth < 4; depth++) {
    candidates.add(new URL('llms.txt', dir).href);
    if (dir.pathname === '/') break;
    dir.pathname = new URL('../', dir).pathname;
  }
  candidates.add(page.origin + '/llms.txt');
  const results = await Promise.all([...candidates].map(async url => {
    const response = await safeFetchOptionalAsset(url);
    return analyzeLlmsTxt({ url, found: response.found, httpStatus: response.status,
      contentType: response.contentType, rawText: response.body, truncated: response.truncated, fullTxtFound: false });
  }));
  const selected = results.find(r => r.state === 'found') ?? results.find(r => r.state !== 'missing') ?? results[results.length - 1];
  const full = await safeFetchOptionalAsset(new URL('llms-full.txt', selected.url).href);
  const html = /text\/html/i.test(full.contentType) || /^\s*<(?:!doctype html|html[\s>])/i.test(full.body);
  selected.fullTxtFound = full.found && !full.truncated && !html && !!full.body.trim();
  selected.fullTxtState = full.found && !full.truncated && (html || !full.body.trim()) ? 'invalid' : assetState({ found: selected.fullTxtFound, httpStatus: full.status });
  selected.note += ' 確認先 ' + results.length + 'か所。' + (selected.found ? ' 検出先 ' + selected.url : '');
  return selected;
}

async function inspectSitemaps(declared: string[], origin: string): Promise<SitemapAnalysis> {
  const candidates = declared.length ? [...new Set(declared)] : [origin + '/sitemap.xml'];
  const results: SitemapAnalysis[] = [];
  // Bound network work per inspection and expose coverage instead of a site-wide total.
  const selected = candidates.slice(0, 6);
  for (let i = 0; i < selected.length; i += 3) {
    results.push(...await Promise.all(selected.slice(i, i + 3).map(async url => {
      const res = await safeFetchOptionalAsset(url, MAX_HTML_BYTES);
      return analyzeSitemapXml({ url, found: res.found, httpStatus: res.status, rawText: res.body,
        truncated: res.truncated, source: declared.length ? 'robots.txt' : 'default-path' });
    })));
  }
  const summary = results.find(r => r.found) ?? results.find(r => r.state !== 'missing') ?? results[0];
  return { ...summary, checkedCount: results.length, declaredCount: candidates.length,
    urlEntryCount: results.reduce((n, r) => n + r.urlEntryCount, 0),
    sitemapEntryCount: results.reduce((n, r) => n + (r.sitemapEntryCount ?? 0), 0),
    incomplete: results.length < candidates.length || (results.length > 1 && results.some(r => !r.found)) };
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
      try { return new URL(envUrl).origin; } catch { /* Use the request origin. */ }
    }
    const proto = req.protocol === 'http' ? 'http' : 'https';
    const rawHost = (req.get('host') || '').trim();
    const safeHost = /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost) ? rawHost : 'localhost:3000';
    return `${proto}://${safeHost}`;
  };

  app.get('/robots.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
    const content = ['User-agent: *', 'Disallow: /api/', '', 'Sitemap: ' + origin + '/sitemap.xml', ''].join('\n');
    res.type('text/plain; charset=utf-8').send(content);
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolvePublicOrigin(req);
    const botUrls = BOT_DETAILED_GUIDES.map(
      (guide) =>
        [
          '  <url>',
          `    <loc>${origin}/?bot=${encodeURIComponent(guide.slug)}</loc>`,
          '  </url>',
        ].join('\n')
    );
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      '  <url>',
      `    <loc>${origin}/</loc>`,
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
      '> 登録不要・サーバー非保存で、公開URLまたは貼り付けHTMLから「従来SEOの基礎」「検索・AIボット13種に対するrobots.txt上の指定」「JavaScriptなしの初期HTML本文」「構造化データ（JSON-LD）」「llms.txt」「sitemap.xml」を事実ベースで検証できる無料Webツールです。',
      '',
      '## 主要ページ',
      `- [CrawlLens トップ・URL診断](${origin}/): URL入力またはHTML貼り付けによる即時技術診断・修正コード生成・印刷/PDF出力`,
      '',
      '## 監視ボット13種の個別解説ページ',
      ...botLines,
      '',
      '## 検証ポリシー',
      '- 取得した設定とCrawlLensによる編集上の目安を表示します。',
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
      const [robotsRes, llmsTxt] = await Promise.all([
        safeFetchOptionalAsset(robotsUrl, MAX_ROBOTS_BYTES),
        inspectLlms(finalParsed),
      ]);

      const robotsIsHtmlFallback =
        robotsRes.found &&
        (robotsRes.contentType.toLowerCase().includes('text/html') ||
          /^(?:<!doctype html|<html[\s>])/i.test(robotsRes.body.trim()));

      const robots = analyzeRobotsTxt({
        robotsUrl,
        found: robotsRes.found && !robotsIsHtmlFallback,
        truncated: robotsRes.truncated,
        httpStatus: robotsRes.status,
        error: robotsIsHtmlFallback
          ? 'robots.txt のURLからHTMLが返されたため、巡回ルールを確認できませんでした。'
          : robotsRes.error,
        rawText: robotsIsHtmlFallback ? '' : robotsRes.body,
        targetPath,
      });

      const sitemap = await inspectSitemaps(robots.sitemaps, origin);

      const pageContentType = pageFetch.headers['content-type'] ?? '';
      const availability = detectPageHtmlUnavailable({
        httpStatus: pageFetch.status,
        contentType: pageContentType,
        html: pageFetch.body,
        headers: pageFetch.headers,
      });

      if (pageFetch.truncated && !availability.unavailable) {
        availability.unavailable = true;
        availability.reason = 'HTMLが取得上限を超えました。全文を確認できないためHTML項目は未計測です。';
      }
      const htmlResult = availability.unavailable
        ? createEmptyHtmlAnalysis()
        : analyzeHtmlDocument({
            html: pageFetch.body,
            finalUrl: pageFetch.finalUrl,
            xRobotsTag: pageFetch.headers['x-robots-tag'] ?? null,
          });

      const report: InspectionReport = {
        analysisVersion: ANALYSIS_VERSION,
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
      Buffer.byteLength(rawRobots, 'utf8') > MAX_ROBOTS_BYTES ||
      Buffer.byteLength(rawLlms, 'utf8') > MAX_TEXT_BYTES
    ) {
      res.status(400).json({
        error: 'robots.txt は500 KiB、llms.txt は256 KBまで入力できます。',
      });
      return;
    }

    let parsedUrl: URL;
    try {
      const candidate = rawTargetUrl
        ? /^https?:\/\//i.test(rawTargetUrl)
          ? rawTargetUrl
          : `https://${rawTargetUrl}`
        : 'https://example.invalid/';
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
      httpStatus: null,
      error: hasRobots
        ? null
        : 'robots.txt は未入力です（貼り付けると13種のボット可否を判定できます）。',
      rawText: rawRobots,
      targetPath,
    });

    const llmsTxt = analyzeLlmsTxt({
      url: `${origin}/llms.txt`,
      found: hasLlms,
      httpStatus: null,
      contentType: 'text/plain; charset=utf-8',
      rawText: rawLlms,
      fullTxtFound: false,
      manual: true,
    });

    llmsTxt.fullTxtState = 'unmeasured';
    const sitemap: SitemapAnalysis = {
      state: 'unmeasured',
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
          manual: true,
          finalUrl: rawTargetUrl.trim() ? finalUrl : '',
          xRobotsTag: null,
        })
      : createEmptyHtmlAnalysis();

    const report: InspectionReport = {
      analysisVersion: ANALYSIS_VERSION,
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      isManual: true,
      inspectedAt: new Date().toISOString(),
      inputUrl: rawTargetUrl.trim() ? finalUrl : '',
      finalUrl,
      origin,
      httpStatus: null,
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

  const production = process.env.NODE_ENV === 'production' || process.argv.includes('--production');
  const distDir = path.resolve(__dirname, 'dist');
  const templatePath = path.join(production ? distDir : __dirname, 'index.html');
  const builtTemplate = production ? await readFile(templatePath, 'utf8') : null;
  const vite = production ? null : await (await import('vite')).createServer({
    server: { middlewareMode: true }, appType: 'spa',
  });
  app.get('/', async (req, res, next) => {
    try {
      const template = builtTemplate ?? await readFile(templatePath, 'utf8');
      const slug = typeof req.query.bot === 'string' ? req.query.bot : '';
      const guide = BOT_DETAILED_GUIDES.find(g => g.slug.toLowerCase() === slug.toLowerCase() || g.userAgent.toLowerCase() === slug.toLowerCase());
      if (slug && !guide) { res.status(404).type('text/plain').send('解説ページが見つかりません。'); return; }
      const html = renderPublicPage(template, resolvePublicOrigin(req), guide);
      res.type('html').send(vite ? await vite.transformIndexHtml(req.originalUrl, html) : html);
    } catch (err) { next(err); }
  });
  if (vite) app.use(vite.middlewares);
  else {
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`CrawlLens server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
