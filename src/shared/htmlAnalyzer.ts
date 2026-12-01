import { SaxesParser } from 'saxes';
import { readCanonical } from './canonical.ts';
import { assetState } from './assetStatus.ts';
import * as cheerio from 'cheerio';
import type {
  HeadingItem,
  JsonLdItem,
  LlmsTxtAnalysis,
  PageMetaSummary,
  RawTextAnalysis,
  SeoCheckItem,
  SeoSummary,
  SitemapAnalysis,
} from './types.ts';

export function detectWafChallenge(
  httpStatus: number,
  html: string,
  headers?: Record<string, string>
): string | null {
  const lower = html.toLowerCase();
  const serverHeader = (headers?.['server'] ?? '').toLowerCase();
  const hasCfMitigated = (headers?.['cf-mitigated'] ?? '').toLowerCase() === 'challenge';

  if (
    hasCfMitigated ||
    ((httpStatus === 403 || httpStatus === 503 || httpStatus === 429) &&
      (lower.includes('just a moment...') ||
        lower.includes('cf-browser-verification') ||
        lower.includes('attention required! | cloudflare') ||
        lower.includes('enable javascript and cookies to continue') ||
        lower.includes('access denied') ||
        serverHeader.includes('cloudflare')))
  ) {
    return `対象サイトのセキュリティ保護（WAF / ボット制限）により外部からのHTML自動取得が制限されています（HTTP ${httpStatus}）。サイト自体の不具合ではなくアクセス制御による応答のため、HTML項目の採点は実施していません。`;
  }

  if (httpStatus === 401 || httpStatus === 403) {
    return `対象URLからアクセス制限応答（HTTP ${httpStatus}）が返されました。ログイン必須ページまたはWAF制限の可能性があるため、HTML項目の採点は実施していません。`;
  }

  if (httpStatus === 429) {
    return '対象サイトから一時的なアクセス制限（HTTP 429）が返されたため、HTML項目の採点は実施していません。時間をおいて再度お試しください。';
  }

  return null;
}

export function detectPageHtmlUnavailable(params: {
  httpStatus: number;
  contentType: string;
  html: string;
  headers?: Record<string, string>;
}): { wafBlocked: boolean; wafNotice: string | null; unavailable: boolean; reason: string | null } {
  const wafNotice = detectWafChallenge(params.httpStatus, params.html, params.headers);
  if (wafNotice) {
    return {
      wafBlocked: true,
      wafNotice,
      unavailable: true,
      reason: wafNotice,
    };
  }

  if ([204, 205, 304].includes(params.httpStatus)) {
    return { wafBlocked: false, wafNotice: null, unavailable: true,
      reason: 'HTTP ' + params.httpStatus + ' は本文を返さない応答のため、HTML項目は未計測です。' };
  }

  if (params.httpStatus >= 400) {
    return {
      wafBlocked: false,
      wafNotice: null,
      unavailable: true,
      reason: `対象URLがエラー応答（HTTP ${params.httpStatus}）を返したため、HTML内容のSEO採点はスキップしました。URLの誤りや削除済みページでないかご確認ください。`,
    };
  }

  const ct = params.contentType.toLowerCase();
  const isHtmlLike =
    ct === '' ||
    ct.includes('text/html') ||
    ct.includes('application/xhtml+xml') ||
    /^<!doctype html/i.test(params.html.trim()) ||
    /^<html[\s>]/i.test(params.html.trim());

  if (!isHtmlLike) {
    const cleanType = params.contentType.split(';')[0].trim() || 'HTML以外';
    return {
      wafBlocked: false,
      wafNotice: null,
      unavailable: true,
      reason: `対象URLはHTMLページではなく「${cleanType}」を返しました。HTML解析はスキップし、ドメインの robots.txt・llms.txt・sitemap.xml のみ表示しています。`,
    };
  }

  return {
    wafBlocked: false,
    wafNotice: null,
    unavailable: false,
    reason: null,
  };
}

export function createEmptyHtmlAnalysis(): {
  meta: PageMetaSummary;
  seoChecks: SeoCheckItem[];
  seoSummary: SeoSummary;
  rawText: RawTextAnalysis;
  jsonLd: {
    count: number;
    validCount: number;
    detectedTypes: string[];
    items: JsonLdItem[];
  };
} {
  return {
    meta: {
      title: '',
      titleLength: 0,
      description: '',
      descriptionLength: 0,
      canonical: null,
      metaRobots: null,
      xRobotsTag: null,
      htmlLang: null,
      viewport: null,
      ogTitle: null,
      ogDescription: null,
      ogImage: null,
      twitterCard: null,
      h1Count: 0,
      headings: [],
      imageTotal: 0,
      imageWithAlt: 0,
      imageMissingAlt: 0,
    },
    seoChecks: [],
    seoSummary: {
      pass: 0,
      warn: 0,
      fail: 0,
      total: 0,
      criticalPass: 0,
      criticalIssues: 0,
      criticalTotal: 0,
      recommendedPass: 0,
      recommendedHints: 0,
      recommendedTotal: 0,
    },
    rawText: {
      visibleCharCount: 0,
      wordEstimate: 0,
      htmlByteLength: 0,
      textToHtmlRatio: 0,
      suspectedClientOnlySpa: false,
      spaReason: null,
      excerpt: '',
    },
    jsonLd: {
      count: 0,
      validCount: 0,
      detectedTypes: [],
      items: [],
    },
  };
}

function collectJsonLdTypes(node: unknown, out: Set<string>): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectJsonLdTypes(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  const rawType = obj['@type'];
  if (typeof rawType === 'string' && rawType.trim()) {
    out.add(rawType.trim());
  } else if (Array.isArray(rawType)) {
    for (const t of rawType) {
      if (typeof t === 'string' && t.trim()) out.add(t.trim());
    }
  }
  if (Array.isArray(obj['@graph'])) {
    collectJsonLdTypes(obj['@graph'], out);
  }
}

function hasNestedKey(node: unknown, key: string): boolean {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some((item) => hasNestedKey(item, key));
  const obj = node as Record<string, unknown>;
  if (key in obj && obj[key] !== null && obj[key] !== '') return true;
  if (Array.isArray(obj['@graph'])) {
    return hasNestedKey(obj['@graph'], key);
  }
  return false;
}

export function summarizeSeoChecks(seoChecks: SeoCheckItem[]): SeoSummary {
  const pass = seoChecks.filter((c) => c.status === 'pass').length;
  const warn = seoChecks.filter((c) => c.status === 'warn').length;
  const fail = seoChecks.filter((c) => c.status === 'fail').length;

  const critical = seoChecks.filter((c) => c.priority === 'critical');
  const recommended = seoChecks.filter((c) => c.priority === 'recommended');

  const criticalPass = critical.filter((c) => c.status === 'pass').length;
  const criticalIssues = critical.filter((c) => c.status === 'fail' || c.status === 'warn').length;

  const recommendedPass = recommended.filter((c) => c.status === 'pass').length;
  const recommendedHints = recommended.filter(
    (c) => c.status === 'fail' || c.status === 'warn'
  ).length;

  return {
    pass,
    warn,
    fail,
    total: pass + warn + fail,
    criticalPass,
    criticalIssues,
    criticalTotal: critical.filter(c => c.status !== 'info').length,
    recommendedPass,
    recommendedHints,
    recommendedTotal: recommended.filter(c => c.status !== 'info').length,
  };
}

function schemaTypedNode(node: unknown, inherited = false): boolean {
  if (Array.isArray(node)) return node.some(item => schemaTypedNode(item, inherited));
  if (!node || typeof node !== 'object') return false;
  const obj = node as Record<string, unknown>;
  const schemaUrl = (v: unknown) => typeof v === 'string' && /^https?:\/\/(?:www\.)?schema\.org\/?$/i.test(v);
  const context = obj['@context'];
  const contexts = Array.isArray(context) ? context : [context];
  const schema = context === undefined ? inherited : contexts.some(c => schemaUrl(c) ||
    (c && typeof c === 'object' && schemaUrl(c['@vocab'])));
  const types = Array.isArray(obj['@type']) ? obj['@type'] : [obj['@type']];
  return types.some(type => typeof type === 'string' && (schema && /^[A-Za-z][\w-]*$/.test(type) ||
    /^https?:\/\/schema\.org\/[A-Za-z][\w-]*$/.test(type))) || schemaTypedNode(obj['@graph'], schema);
}

function parseServingDate(raw: string): number | null {
  const value = raw.trim();
  // Avoid JS coercions like Date.parse("1") and invalid calendar days rolling into March.
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i.exec(value);
  if (iso) {
    const date = iso[1] + '-' + iso[2] + '-' + iso[3];
    const midnight = Date.parse(date);
    if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== date) return null;
  } else {
    const month = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i.exec(value);
    if (!month) return null;
    const before = value.slice(0, month.index), after = value.slice(month.index + month[0].length);
    const dayFirst = /(?:^|\D)(\d{1,2})[\s-]+$/.exec(before);
    const monthFirst = /^[\s-]+(\d{1,2})[,\s-]+(\d{4})\b/.exec(after);
    const day = Number(dayFirst?.[1] ?? monthFirst?.[1]);
    const yearText = dayFirst ? /^[\s-]+(\d{4}|\d{2})\b/.exec(after)?.[1] : monthFirst?.[2];
    if (!yearText || !day) return null;
    const yr = Number(yearText);
    const year = yearText.length === 4 ? yr : yr < 50 ? 2000 + yr : 1900 + yr;
    const index = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(month[1].slice(0, 3).toLowerCase());
    if (day > new Date(Date.UTC(year, index + 1, 0)).getUTCDate()) return null;
  }
  const utc = iso && value.length > 10 && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value + 'Z' : value;
  const timestamp = Date.parse(utc);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function indexability(directives: { agent: string; value: string }[], header: string | string[] | null, manual: boolean): SeoCheckItem {
  const rules = [...directives];
  // Each header line starts a new scope. A comma after an RFC date's weekday stays in the date.
  for (const line of Array.isArray(header) ? header : header ? [header] : []) {
    let agent = 'robots';
    for (const part of line.split(/,\s*(?=[A-Za-z_*][\w*-]*(?:\s*:|\s*(?:,|$)))/)) {
      let value = part.trim().toLowerCase();
      const prefix = /^([\w*-]+)\s*:\s*(.*)$/.exec(value);
      if (prefix && !['max-snippet', 'max-image-preview', 'max-video-preview', 'unavailable_after'].includes(prefix[1])) {
        agent = prefix[1] === '*' ? 'robots' : prefix[1];
        value = prefix[2];
      }
      if (value) rules.push({ agent, value });
    }
  }
  const excluded = new Set<string>();
  const snippets = new Set<string>();
  const images = new Set<string>();
  const deadlineNotes: string[] = [];
  let expiredForGoogle = false;
  const measuredAt = Date.now();
  for (const rule of rules) {
    const tokens = rule.value.toLowerCase().replace(/\s*:\s*/g, ':').split(/[,\s]+/);
    if (tokens.includes('noindex') || tokens.includes('none')) excluded.add(rule.agent);
    if (tokens.includes('max-image-preview:none')) images.add(rule.agent);
    if (tokens.includes('nosnippet') || tokens.includes('max-snippet:0')) snippets.add(rule.agent);
    for (const part of rule.value.split(/,\s*(?=[A-Za-z_*][\w*-]*(?:\s*:|\s*(?:,|$)))/)) {
      const match = /(?:^|\s)unavailable_after\s*:\s*(.*)$/i.exec(part);
      if (!match) continue;
      const date = parseServingDate(match[1]);
      const target = rule.agent === 'robots' || rule.agent === 'googlebot' ? 'Google検索' : rule.agent;
      if (date === null) deadlineNotes.push(target + 'の掲載期限の日付を解釈できません。');
      else if (target !== 'Google検索' && target !== 'googlebot-news') deadlineNotes.push(target + ' 宛てに掲載期限の指定があります。提供元の対応を確認してください。');
      else {
        const expired = date <= measuredAt;
        if (expired && target === 'Google検索') expiredForGoogle = true;
        deadlineNotes.push(target + 'の掲載期限（' + match[1].trim() + '）' + (expired ? 'が過ぎています。' : 'が設定されています。'));
      }
    }
  }
  const universal = excluded.has('robots');
  const evidence = rules.map(r => r.agent + ': ' + r.value).join(' / ');
  const notes = [...deadlineNotes];
  if (universal) notes.push('共通の noindex / none 指定があります。検索に公開する意図がある場合は設定を確認してください。');
  else if (excluded.size) notes.push([...excluded].join('・') + ' 宛ての登録制限です。各サービスが対応する指示と公開方針を確認してください。');
  if (snippets.size) notes.push([...snippets].join('・') + ' 宛ての抜粋制限があります。');
  if (images.size) notes.push([...images].join('・') + ' 宛てに画像プレビューを非表示にする指定があります。');
  if (!excluded.size && !deadlineNotes.length) notes.push('解析した指示には検索登録を拒否する指定が見つかりませんでした。');
  if (manual) notes.push('HTTP ヘッダーは未計測です。');
  return {
    id: 'indexability', priority: 'critical', category: 'index', label: '検索登録・抜粋の指示',
    status: universal || expiredForGoogle ? 'fail' : excluded.size || snippets.size || deadlineNotes.length ? 'warn' : 'pass',
    observed: evidence || '解析した範囲に noindex 指定なし',
    guidance: notes.join(' '), expiredForGoogle,
  };
}

export function analyzeHtmlDocument(params: {
  html: string;
  finalUrl: string;
  xRobotsTag: string | string[] | null;
  linkHeaders?: string[];
  manual?: boolean;
}): {
  meta: PageMetaSummary;
  seoChecks: SeoCheckItem[];
  seoSummary: SeoSummary;
  rawText: RawTextAnalysis;
  jsonLd: {
    count: number;
    validCount: number;
    detectedTypes: string[];
    items: JsonLdItem[];
  };
} {
  const $ = cheerio.load(params.html, { scriptingEnabled: false });

  const getAllMetaContents = (attr: 'name' | 'property', target: string): string[] => {
    const lowerTarget = target.toLowerCase();
    const results: string[] = [];
    $('meta').each((_, el) => {
      const val = $(el).attr(attr)?.trim().toLowerCase();
      if (val === lowerTarget) {
        const content = $(el).attr('content')?.replace(/\s+/g, ' ').trim();
        if (content) results.push(content);
      }
    });
    return results;
  };

  const getMetaContent = (
    attr: 'name' | 'property',
    target: string,
    fallbackAttr?: 'name' | 'property'
  ): string | null => {
    const primary = getAllMetaContents(attr, target);
    if (primary.length > 0) return primary[0];
    if (fallbackAttr) {
      const fallback = getAllMetaContents(fallbackAttr, target);
      if (fallback.length > 0) return fallback[0];
    }
    return null;
  };

  const title = $('head > title').first().text().replace(/\s+/g, ' ').trim();
  const description = getMetaContent('name', 'description') ?? '';

  const canonicalResult = readCanonical($, params.finalUrl, params.linkHeaders ?? []);
  const { canonical, resolvedCanonical } = canonicalResult;

  const directives = ['robots', 'googlebot', 'googlebot-news', 'bingbot', 'oai-searchbot', 'perplexitybot',
    'claude-searchbot', 'gptbot', 'claudebot', 'google-extended'].flatMap(agent =>
      getAllMetaContents('name', agent).map(value => ({ agent, value })));
  const metaRobots = directives.map(d => d.agent === 'robots' ? d.value : d.agent + ': ' + d.value).join(' / ') || null;
  const htmlLang = $('html').attr('lang')?.trim() ?? null;
  const viewport = getMetaContent('name', 'viewport');

  const ogType = getMetaContent('property', 'og:type', 'name');
  const ogUrl = getMetaContent('property', 'og:url', 'name');
  const ogTitle = getMetaContent('property', 'og:title', 'name');
  const ogDescription = getMetaContent('property', 'og:description', 'name');
  const ogImage = getMetaContent('property', 'og:image', 'name');
  const twitterCard = getMetaContent('name', 'twitter:card', 'property');

  const headings: HeadingItem[] = [];
  $('h1, h2, h3').each((_, el) => {
    const tag = el.tagName.toLowerCase();
    const level = Number(tag.slice(1));
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (text && headings.length < 30) {
      headings.push({ level, text: text.slice(0, 120) });
    }
  });
  const h1Count = $('h1').length;
  const namedH1 = $('h1').filter((_, el) => Boolean($(el).text().trim() || $(el).attr('aria-label')?.trim() || $(el).find('img[alt]').toArray().some(img => $(img).attr('alt')?.trim()))).length;
  const mobileViewport = /(?:^|[,;])\s*width\s*=\s*device-width\s*(?:$|[,;])/i.test(viewport ?? '');
  const otherFormats = [ $('[itemscope][itemtype*="schema.org"]').length && 'Microdata', $('[typeof]').length && 'RDFa'].filter(Boolean);

  let imageTotal = 0;
  let imageWithAlt = 0;
  let imageMissingAlt = 0;
  $('img').each((_, el) => {
    imageTotal += 1;
    const alt = $(el).attr('alt');
    if (alt !== undefined) {
      imageWithAlt += 1;
    } else {
      imageMissingAlt += 1;
    }
  });

  // Extract JSON-LD blocks (supports charset parameters and case-insensitive type)
  const jsonLdItems: JsonLdItem[] = [];
  const allTypes = new Set<string>();
  let ldIndex = 0;
  $('script[type]').each((_, el) => {
    const typeAttr = ($(el).attr('type') ?? '').split(';')[0].trim().toLowerCase();
    if (typeAttr !== 'application/ld+json') return;
    const raw = $(el).html()?.trim() ?? '';
    if (!raw) return;
    ldIndex += 1;
    try {
      const parsed = JSON.parse(raw);
      if (parsed === null || typeof parsed !== 'object') {
        throw new Error('JSON-LDはオブジェクトまたは配列である必要があります');
      }
      const localTypes = new Set<string>();
      collectJsonLdTypes(parsed, localTypes);
      for (const t of localTypes) allTypes.add(t);

      jsonLdItems.push({
        index: ldIndex,
        valid: true,
        schemaTyped: schemaTypedNode(parsed),
        types: Array.from(localTypes),
        hasAuthor: hasNestedKey(parsed, 'author') || hasNestedKey(parsed, 'publisher'),
        hasDatePublished: hasNestedKey(parsed, 'datePublished'),
        hasDateModified: hasNestedKey(parsed, 'dateModified'),
        hasHeadlineOrName: hasNestedKey(parsed, 'headline') || hasNestedKey(parsed, 'name'),
        rawPreview: raw.slice(0, 600),
      });
    } catch (err) {
      jsonLdItems.push({
        index: ldIndex,
        valid: false,
        types: [],
        hasAuthor: false,
        hasDatePublished: false,
        hasDateModified: false,
        hasHeadlineOrName: false,
        error: err instanceof Error ? err.message : 'JSON構文エラー',
        rawPreview: raw.slice(0, 400),
      });
    }
  });

  // Collect SPA signals before pruning non-visible elements in-place
  const hasSpaMount =
    $('#root').length > 0 ||
    $('#app').length > 0 ||
    $('#__next').length > 0 ||
    $('#__nuxt').length > 0;
  const scriptCount = $('script[src]').length;

  // No-JS raw text extraction on the same parsed DOM
  $('script, style, svg, template, iframe, [hidden]').remove();
  $('[style]').filter((_, el) => /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\s*(?:!important\s*)?(?:;|$)/i.test($(el).attr('style') ?? '')).remove();
  const rawVisibleText = ($('body').length ? $('body').text() : $.root().text())
    .replace(/\s+/g, ' ')
    .trim();

  // Extract main-content text excluding chrome (header/nav/footer/aside) to avoid SPA false-greens
  $('nav, footer, aside, body > header').remove();
  const mainSelector = 'main, article, [role="main"]';
  const primaryRegions = $(mainSelector).filter((_, el) => $(el).parents(mainSelector).length === 0);
  let mainVisibleText = '';
  if (primaryRegions.length > 0) {
    mainVisibleText = primaryRegions
      .map((_, el) => $(el).text())
      .get()
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  } else {
    $('header').remove();
    mainVisibleText = ($('body').length ? $('body').text() : $.root().text())
      .replace(/\s+/g, ' ')
      .trim();
  }

  const textEncoder = new TextEncoder();
  const visibleCharCount = rawVisibleText.length;
  const mainContentCharCount = mainVisibleText.length;
  const htmlByteLength = textEncoder.encode(params.html).byteLength;
  const textByteLength = textEncoder.encode(rawVisibleText).byteLength;
  const textToHtmlRatio =
    htmlByteLength > 0 ? Math.round((textByteLength / htmlByteLength) * 1000) / 10 : 0;

  const suspectedClientOnlySpa = mainContentCharCount < 80 && (hasSpaMount && scriptCount > 0 || scriptCount >= 2);
  const spaReason = suspectedClientOnlySpa
    ? '初期HTMLの本文が少なく、描画用のスクリプトがあります。ブラウザーで表示される本文と比べてください。'
    : null;

  const rawText: RawTextAnalysis = {
    visibleCharCount,
    mainContentCharCount,
    wordEstimate: rawVisibleText ? rawVisibleText.split(/\s+/).length : 0,
    htmlByteLength,
    textToHtmlRatio,
    suspectedClientOnlySpa,
    spaReason,
    excerpt: (mainVisibleText.length >= 40 ? mainVisibleText : rawVisibleText).slice(0, 900),
  };

  // Build factual SEO checklist separated by critical vs recommended priority
  const isHttps = params.finalUrl.startsWith('https://');

  const httpUrl = (value: string | null) => {
    try { return !!value && /^https?:$/.test(new URL(value).protocol); } catch { return false; }
  };
  const ogpComplete = Boolean(ogTitle && ogType && httpUrl(ogImage) && httpUrl(ogUrl));
  const ogpObserved = [ ['title', ogTitle], ['type', ogType], ['url', ogUrl], ['image', ogImage] ]
    .map(([key, val]) => 'og:' + key + '=' + (!val ? '無' : ['url', 'image'].includes(key!) && !httpUrl(val) ? '相対パスまたは不正なURL' : '有')).join(' / ');
  const ogpGuidance = ogpComplete ? 'Open Graph の基本4項目を確認しました。各サービスでの実際の表示は未計測です。'
    : 'og:title・og:type・og:image・og:url を確認してください。画像とページには絶対URLを指定します。og:description は任意です。';

  const seoChecks: SeoCheckItem[] = [
    {
      id: 'https',
      priority: 'critical',
      category: 'index',
      label: 'HTTPS暗号化通信',
      status: params.manual ? 'info' : isHttps ? 'pass' : 'warn',
      observed: params.manual ? '未計測（貼り付け診断）' : isHttps ? 'このURLにHTTPSで到達' : 'このURLにHTTPで到達',
      guidance: params.manual ? '想定URLから実際の通信方式や転送設定は確認できません。'
        : isHttps ? '取得したページの最終URLはHTTPSです。' : 'このURLのHTTPS配信と転送設定を確認してください。',
    },
    indexability(directives, params.xRobotsTag, !!params.manual),
    {
      id: 'title',
      priority: 'critical',
      category: 'meta',
      label: 'titleタグの設定と長さ',
      status: !title
        ? 'fail'
        : title.length >= 10 && title.length <= 65
          ? 'pass'
          : 'warn',
      observed: title
        ? `${title.length}文字「${title.slice(0, 60)}${title.length > 60 ? '…' : ''}」`
        : '未設定',
      guidance: !title
        ? 'ページの主題を示す<title>タグを設定してください。'
        : title.length > 65
          ? 'CrawlLensの編集目安より長めです。検索結果で表示される長さは端末の幅によります。'
          : title.length < 10
            ? 'やや短めです。ページ内容が具体的に伝わる語句を含めると親切です。'
            : 'CrawlLensの文字数の目安に収まっています。',
    },
    {
      id: 'h1',
      priority: 'critical',
      category: 'structure',
      label: 'H1見出し構造',
      status: h1Count > 0 && namedH1 === h1Count ? 'pass' : 'warn',
      observed: 'H1 ' + h1Count + '個（テキストまたは名前あり ' + namedH1 + '個）',
      guidance: !h1Count || namedH1 < h1Count ? '主題を読み取れる見出しがあるか確認してください。' : '見出しに名前があります。見出しの理想個数は決まっていません。',
    },
    {
      id: 'no-js-text',
      priority: 'critical',
      category: 'structure',
      label: '初期HTMLのメイン本文',
      status: suspectedClientOnlySpa && !mainContentCharCount ? 'fail' : !suspectedClientOnlySpa && mainContentCharCount >= 120 ? 'pass' : 'warn',
      observed: `メイン本文 ${mainContentCharCount.toLocaleString('ja-JP')}文字（ページ全体 ${visibleCharCount.toLocaleString('ja-JP')}文字・比率 ${textToHtmlRatio}%）`,
      guidance: suspectedClientOnlySpa
        ? spaReason ?? 'SSRまたは静的HTML出力の検討をおすすめします。'
        : mainContentCharCount >= 120
          ? '初期HTMLから抽出した本文がCrawlLensの目安（120文字）に達しています。'
          : '初期HTMLのメイン本文テキストが少なめです。重要な説明文が画像内文字やJS遅延描画になっていないか確認してください。',
    },
    {
      id: 'description',
      priority: 'recommended',
      category: 'meta',
      label: 'meta descriptionの設定',
      status: !description
        ? 'warn'
        : description.length >= 50 && description.length <= 170
          ? 'pass'
          : 'warn',
      observed: description ? `${description.length}文字` : '未設定',
      guidance: !description
        ? '必須ではありませんが、要約文を設定すると検索結果や引用時の文脈把握に役立ちます。'
        : description.length > 170
          ? 'CrawlLensの編集目安より長めです。Googleは検索語と端末に応じて抜粋を選びます。'
          : description.length < 50
            ? 'CrawlLensの編集目安より短めです。ページの要点が伝わるか確認してください。'
            : 'CrawlLensの文字数の目安に収まっています。',
    },
    {
      id: 'canonical',
      priority: 'recommended',
      category: 'index',
      label: 'canonical（正規URL）宣言',
      status: canonicalResult.status,
      observed: canonicalResult.observed,
      guidance: canonicalResult.guidance,
    },
    {
      id: 'lang-viewport',
      priority: 'recommended',
      category: 'structure',
      label: '言語宣言（lang）とモバイル対応（viewport）',
      status: htmlLang && mobileViewport ? 'pass' : 'warn',
      observed: 'lang=' + (htmlLang || '未設定') + ' / viewport=' + (viewport || '未設定'),
      guidance: 'lang は読み上げなどに使う言語宣言です。' + (mobileViewport ? '端末幅の指定があります。' : '端末幅に合わせた表示になるか確認してください。') + '実際のレイアウトは未計測です。',
    },
    {
      id: 'ogp',
      priority: 'recommended',
      category: 'social',
      label: 'OGP・SNS共有メタデータ',
      status: ogpComplete ? 'pass' : 'warn',
      observed: ogpObserved,
      guidance: ogpGuidance,
    },
    {
      id: 'structured-data',
      priority: 'recommended',
      category: 'structure',
      label: '構造化データの形式と型',
      status: jsonLdItems.some(i => !i.valid) ? 'fail' : jsonLdItems.length
        ? jsonLdItems.every(i => i.schemaTyped) ? 'pass' : 'warn' : otherFormats.length ? 'info' : 'warn',
      observed: ['JSON-LD ' + jsonLdItems.length + '件', ...allTypes, ...otherFormats].join(' / '),
      guidance: jsonLdItems.some(i => !i.valid) ? 'JSON-LD の構文または値の形式を確認してください。'
        : jsonLdItems.length && !jsonLdItems.every(i => i.schemaTyped) ? 'Schema.org の型・コンテキストを特定できないブロックがあります。'
        : '検出した形式を表示しています。型別の必須属性・内容の正しさ・リッチリザルトへの適格性は個別に確認してください。',
    },
  ];

  const seoSummary = summarizeSeoChecks(seoChecks);

  return {
    meta: {
      title,
      titleLength: title.length,
      description,
      descriptionLength: description.length,
      canonical,
      resolvedCanonical,
      metaRobots,
      xRobotsTag: Array.isArray(params.xRobotsTag) ? params.xRobotsTag.join('\n') : params.xRobotsTag,
      htmlLang,
      viewport,
      ogType,
      ogUrl,
      ogTitle,
      ogDescription,
      ogImage,
      twitterCard,
      h1Count,
      headings,
      imageTotal,
      imageWithAlt,
      imageMissingAlt,
    },
    seoChecks,
    seoSummary,
    rawText,
    jsonLd: {
      count: jsonLdItems.length,
      validCount: jsonLdItems.filter((i) => i.valid).length,
      detectedTypes: Array.from(allTypes),
      items: jsonLdItems,
    },
  };
}

export function analyzeLlmsTxt(params: {
  url: string;
  found: boolean;
  httpStatus: number | null;
  contentType: string;
  rawText: string;
  fullTxtFound: boolean;
  manual?: boolean;
  truncated?: boolean;
}): LlmsTxtAnalysis {
  const trimmed = params.rawText.trim();
  const isHtmlFallback =
    params.found &&
    (params.contentType.toLowerCase().includes('text/html') ||
      /^<!doctype html/i.test(trimmed) ||
      /^<html[\s>]/i.test(trimmed));

  if (!params.found || isHtmlFallback || params.truncated) {
    const state = params.truncated ? 'unknown' : isHtmlFallback ? 'invalid' : assetState({found: false, httpStatus: params.httpStatus}, params.manual);
    return {
      url: params.url,
      found: false,
      httpStatus: params.httpStatus,
      isLikelyHtmlFallback: isHtmlFallback,
      state,
      fullTxtFound: params.fullTxtFound,
      title: null,
      summaryLine: null,
      linkCount: 0,
      byteLength: 0,
      rawSnippet: '',
      note: state === 'unknown' ? '応答または全文を取得できず、設置状況は判定できません。'
        : state === 'invalid' ? '確認先がHTMLを返しました。llms.txt の内容は確認できません。'
        : state === 'unmeasured' ? 'llms.txt は未入力です。' : '確認したURLにファイルはありません。llms.txt は任意の提案です。',
    };
  }

  const lines = trimmed.replace(/\r\n/g, '\n').split('\n');
  const titleLine = lines.find((l) => /^#\s+/.test(l))?.replace(/^#\s+/, '').trim() ?? null;
  const summaryLine = lines.find((l) => /^>\s+/.test(l))?.replace(/^>\s+/, '').trim() ?? null;
  const baseLine = lines.find(l => /^Base URL:\s*https?:\/\//i.test(l))?.replace(/^Base URL:\s*/i, '').trim();
  const base = baseLine ? baseLine.replace(/\/?$/, '/') : params.url;
  const linkMatches = [...trimmed.matchAll(/\[[^\]\n]+\]\(<?([^\s)>]+)>?(?:\s+["'][^)]*["'])?\)/g)].filter(match => {
    try { return /^https?:$/.test(new URL(match[1], base).protocol); } catch { return false; }
  });

  return {
    url: params.url,
    found: true,
    httpStatus: params.httpStatus,
    isLikelyHtmlFallback: false,
    state: titleLine ? 'found' : 'invalid',
    fullTxtFound: params.fullTxtFound,
    title: titleLine,
    summaryLine,
    linkCount: linkMatches.length,
    byteLength: new TextEncoder().encode(trimmed).byteLength,
    rawSnippet: trimmed.slice(0, 1800),
    note: titleLine
      ? `見出しとリンクを確認しました（リンク ${linkMatches.length} 件）。`
      : 'llms.txt は設置されていますが、提案で必須の「# サイト名」見出しが見当たりませんでした。',
  };
}

export function analyzeSitemapXml(params: {
  url: string; found: boolean; httpStatus: number | null; rawText: string;
  source: 'robots.txt' | 'default-path'; truncated?: boolean;
}): SitemapAnalysis {
  const result: SitemapAnalysis = {
    url: params.url, found: false, httpStatus: params.httpStatus, source: params.source, isXml: false,
    urlEntryCount: 0, sitemapEntryCount: 0, state: assetState({ found: false, httpStatus: params.httpStatus }),
  };
  if (!params.found || params.truncated) return result;
  const parser = new SaxesParser({ xmlns: true });
  const stack: string[] = [];
  let root = '', rootNamespace = '', text = '', inLoc = false, entryLocs = 0, count = 0;
  parser.on('doctype', () => { throw new Error('Unsupported sitemap document type'); });
  parser.on('opentag', tag => {
    if (!stack.length) {
      root = tag.local;
      rootNamespace = tag.uri;
      if (!['urlset', 'sitemapindex'].includes(root) || rootNamespace !== 'http://www.sitemaps.org/schemas/sitemap/0.9') throw new Error('Invalid sitemap root');
    }
    const name = tag.uri === rootNamespace ? tag.local : '';
    stack.push(name);
    if (stack.length === 2) entryLocs = 0;
    if (stack.length === 3 && stack[1] === (root === 'urlset' ? 'url' : 'sitemap') && name === 'loc') {
      text = '';
      inLoc = true;
    }
    if (inLoc && stack.length > 3) throw new Error('Invalid loc element');
  });
  parser.on('text', value => { if (inLoc) text += value; });
  parser.on('cdata', value => { if (inLoc) text += value; });
  parser.on('closetag', () => {
    if (inLoc && stack.length === 3) {
      if (!/^https?:$/.test(new URL(text.trim()).protocol) || ++entryLocs !== 1) throw new Error('Invalid sitemap URL');
      inLoc = false;
      count++;
    }
    if (stack.length === 2 && stack[1] === (root === 'urlset' ? 'url' : 'sitemap') && entryLocs !== 1) throw new Error('Missing loc');
    stack.pop();
  });
  try {
    parser.write(params.rawText).close();
    if (!count) return { ...result, state: 'invalid' };
    return { ...result, found: true, isXml: true, state: 'found',
      urlEntryCount: root === 'urlset' ? count : 0, sitemapEntryCount: root === 'sitemapindex' ? count : 0 };
  } catch {
    return { ...result, state: 'invalid' };
  }
}
