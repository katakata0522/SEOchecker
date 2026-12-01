import { ANALYSIS_VERSION } from './src/shared/reportVersion.ts';
import { decodeBuffer } from 'encoding-sniffer';
import { gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { decodeHttpBody, requestPublic } from './src/server/publicHttp.ts';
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
import { analyzeRobotsTxt, getBlockedSearchBots } from './src/shared/robotsParser.ts';
import type { InspectionReport, RedirectHop, LlmsTxtAnalysis, SitemapAnalysis } from './src/shared/types.ts';
import {
  normalizeAndValidateInputUrl,
} from './src/shared/urlSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const unzip = promisify(gunzip);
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

function headerLines(value?: string | string[]): string[] {
  return Array.isArray(value) ? value : value ? [value] : [];
}

async function readResponseBody(body: AsyncIterable<Buffer>, limit: number, contentType: string, kind: 'page' | 'text' | 'sitemap') {
  let length = 0, truncated = false;
  const chunks: Buffer[] = [];
  for await (const chunk of body) {
    const remaining = limit - length;
    chunks.push(chunk.subarray(0, remaining));
    length += Math.min(chunk.length, remaining);
    if (chunk.length > remaining) { truncated = true; break; }
  }
  let bytes: Buffer = Buffer.concat(chunks, length);
  // A .gz sitemap is a compressed file, independent of HTTP Content-Encoding.
  if (kind === 'sitemap' && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (truncated) return { body: '', truncated: true };
    try { bytes = await unzip(bytes, { maxOutputLength: limit }); }
    catch (err) { return { body: '', truncated: (err as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE' }; }
  }
  const declared = /charset\s*=\s*["']?([^;"'\s]+)/i.exec(contentType)?.[1];
  const html = kind === 'page' && (!contentType || /(?:html|xhtml)/i.test(contentType) || /<(?:!doctype html|html)\b/i.test(bytes.subarray(0, 200).toString('latin1')));
  if (html) return { body: decodeBuffer(bytes, { transportLayerEncodingLabel: declared, defaultEncoding: 'UTF-8' }), truncated };
  let decoder: TextDecoder;
  try { decoder = new TextDecoder(declared || 'utf-8'); } catch { decoder = new TextDecoder(); }
  return { body: decoder.decode(bytes), truncated };
}

async function safeFetchPublicUrl(initialUrl: string, maxBytes: number, accept: string, kind: 'page' | 'text' | 'sitemap' = 'page') {
  let currentUrl = initialUrl;
  const redirectChain: RedirectHop[] = [];
  const startedAt = Date.now();
  for (let redirectCount = 0; ; redirectCount++) {
    const { response, url } = await requestPublic(currentUrl, accept, AbortSignal.timeout(FETCH_TIMEOUT_MS));
    currentUrl = url;
    const status = response.statusCode;
    redirectChain.push({ url: currentUrl, status });
    const location = headerLines(response.headers.location)[0];
    if ([301, 302, 303, 307, 308].includes(status) && location) {
      response.body.on('error', () => {}).destroy();
      if (redirectCount === MAX_REDIRECTS) throw new Error('リダイレクト回数が上限（5回）を超えました。');
      currentUrl = new URL(location, currentUrl).href;
      continue;
    }
    const headers: Record<string,string> = {};
    for (const [key, value] of Object.entries(response.headers)) headers[key] = headerLines(value).join(', ');
    let body;
    try {
      const decoded = decodeHttpBody(response.body, headers['content-encoding'] ?? '', status);
      body = await readResponseBody(decoded, maxBytes, headers['content-type'] ?? '', kind);
    } finally {
      if (!response.body.destroyed) response.body.on('error', () => {}).destroy();
    }
    return { ...body, finalUrl: currentUrl, status, redirectCount, redirectChain, elapsedMs: Date.now() - startedAt, headers,
      robotsHeaders: headerLines(response.headers['x-robots-tag']), linkHeaders: headerLines(response.headers.link) };
  }
}

async function safeFetchOptionalAsset(url: string, limit = MAX_TEXT_BYTES, kind: 'text' | 'sitemap' = 'text'): Promise<{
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
      'text/plain, application/xml, text/xml, */*;q=0.5', kind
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

async function robotsAlongChain(chain: RedirectHop[]) {
  const assets = new Map<string, ReturnType<typeof safeFetchOptionalAsset>>();
  const analyses = await Promise.all(chain.map(async hop => {
    const page = new URL(hop.url);
    const url = page.origin + '/robots.txt';
    if (!assets.has(url)) assets.set(url, safeFetchOptionalAsset(url, MAX_ROBOTS_BYTES));
    const asset = await assets.get(url)!;
    const html = asset.found && (/text\/html/i.test(asset.contentType) || /^(?:<!doctype html|<html[\s>])/i.test(asset.body.trim()));
    const analysis = analyzeRobotsTxt({ robotsUrl: url, found: asset.found && !html, truncated: asset.truncated,
      httpStatus: asset.status, error: html ? 'robots.txt のURLからHTMLが返されました。' : asset.error,
      rawText: html ? '' : asset.body, targetPath: page.pathname + page.search });
    return analysis;
  }));
  return { robots: analyses[analyses.length - 1], redirectChain: chain.map((hop, i) => ({
    ...hop, blockedSearchBots: analyses[i].summary.searchAllowed === null ? null : getBlockedSearchBots(analyses[i]).map(bot => bot.userAgent),
  })) };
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
      const res = await safeFetchOptionalAsset(url, MAX_HTML_BYTES, 'sitemap');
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

export async function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const resolvePublicOrigin = (req: express.Request): string => {
    const envUrl = process.env.APP_URL?.trim();
    if (envUrl && /^https?:\/\//i.test(envUrl)) {
      try {
        const base = new URL(envUrl);
        return base.origin + base.pathname.replace(/\/+$/, '');
      } catch { /* Use the request origin. */ }
    }
    const proto = req.protocol === 'http' ? 'http' : 'https';
    const rawHost = (req.get('host') || '').trim();
    const safeHost = /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost) ? rawHost : 'localhost:3000';
    return `${proto}://${safeHost}`;
  };

  app.get('/robots.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
    const content = ['User-agent: *', 'Disallow: ' + new URL(origin + '/api/').pathname, '', 'Sitemap: ' + origin + '/sitemap.xml', ''].join('\n');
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
      '> 公開URLまたは貼り付けHTMLから、従来SEOの基礎、13種のボットに対するrobots.txtの指定、初期HTMLの本文、構造化データ、llms.txt、sitemap.xmlを確認できます。',
      '',
      '## 主要ページ',
      `- [CrawlLens トップ・URL診断](${origin}/): URL入力またはHTML貼り付けによる即時技術診断・修正コード生成・印刷/PDF出力`,
      '',
      '## 監視ボット13種の個別解説ページ',
      ...botLines,
      '',
      '## 検証ポリシー',
      '- 取得した設定とCrawlLensによる編集上の目安を表示します。',
      '- 診断履歴はブラウザーに保存します。配信サーバーのアクセスログにはリクエスト先や日時などが残る場合があります。',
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
      const [{ robots, redirectChain }, llmsTxt] = await Promise.all([
        robotsAlongChain(pageFetch.redirectChain), inspectLlms(finalParsed),
      ]);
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
            xRobotsTag: pageFetch.robotsHeaders,
            linkHeaders: pageFetch.linkHeaders,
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
        redirectChain,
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
    app.use((_req, res) => res.status(404).type('text/plain').send('指定されたページまたはファイルが見つかりません。'));
  }

  return app;
}

async function startServer() {
  const app = await createApp();
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`CrawlLens server listening on http://0.0.0.0:${port}`);
  });
}

if (process.env.CRAWLLENS_CGI !== '1') void startServer();
