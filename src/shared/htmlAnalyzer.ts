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
    total: seoChecks.length,
    criticalPass,
    criticalIssues,
    criticalTotal: critical.length,
    recommendedPass,
    recommendedHints,
    recommendedTotal: recommended.length,
  };
}

export function analyzeHtmlDocument(params: {
  html: string;
  finalUrl: string;
  xRobotsTag: string | null;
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
  const $ = cheerio.load(params.html);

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

  const title = $('title').first().text().replace(/\s+/g, ' ').trim();
  const description = getMetaContent('name', 'description') ?? '';

  let canonical: string | null = null;
  $('link[rel]').each((_, el) => {
    if (canonical !== null) return;
    const relTokens = ($(el).attr('rel') ?? '').toLowerCase().split(/\s+/);
    if (relTokens.includes('canonical')) {
      const href = $(el).attr('href')?.trim();
      if (href) canonical = href;
    }
  });

  const metaRobotsDirectList = getAllMetaContents('name', 'robots');
  const metaGooglebotList = getAllMetaContents('name', 'googlebot');
  const aiMetaDirectives: string[] = [];
  for (const botMetaName of ['oai-searchbot', 'perplexitybot', 'gptbot', 'claudebot', 'google-extended']) {
    const vals = getAllMetaContents('name', botMetaName);
    if (vals.length > 0) {
      aiMetaDirectives.push(`${botMetaName}: ${vals.join(', ')}`);
    }
  }
  const metaRobotsDirect = metaRobotsDirectList.length > 0 ? metaRobotsDirectList.join(', ') : null;
  const metaGooglebot = metaGooglebotList.length > 0 ? metaGooglebotList.join(', ') : null;
  const metaRobots = [
    metaRobotsDirect,
    metaGooglebot ? `googlebot: ${metaGooglebot}` : null,
    ...aiMetaDirectives,
  ]
    .filter(Boolean)
    .join(' / ') || null;
  const htmlLang = $('html').attr('lang')?.trim() ?? null;
  const viewport = getMetaContent('name', 'viewport');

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
  $('script, style, noscript, svg, template, iframe').remove();
  const rawVisibleText = ($('body').length ? $('body').text() : $.root().text())
    .replace(/\s+/g, ' ')
    .trim();

  // Extract main-content text excluding chrome (header/nav/footer/aside) to avoid SPA false-greens
  const primaryRegions = $('main, article, [role="main"]');
  let mainVisibleText = '';
  if (primaryRegions.length > 0) {
    mainVisibleText = primaryRegions
      .map((_, el) => $(el).text())
      .get()
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  } else {
    $('header, nav, footer, aside').remove();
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

  let suspectedClientOnlySpa = false;
  let spaReason: string | null = null;
  if (visibleCharCount < 140 && (hasSpaMount || scriptCount >= 2)) {
    suspectedClientOnlySpa = true;
    spaReason =
      '素のHTMLに含まれる本文テキストが極端に少なく、JavaScript実行後に描画されるSPA構造の可能性があります。JSを実行しないAI検索ボットには本文がほとんど読まれない場合があります。';
  } else if (mainContentCharCount < 80 && (hasSpaMount || scriptCount >= 2)) {
    suspectedClientOnlySpa = true;
    spaReason =
      'ヘッダーやフッター等の周辺テキストは存在しますが、メイン領域（本文）の初期HTMLテキストが極端に少ない状態です。本文がJavaScriptで後から描画されている可能性があります。';
  } else if (visibleCharCount < 60 && htmlByteLength > 3000) {
    suspectedClientOnlySpa = true;
    spaReason =
      'HTMLサイズに対して初期テキストが非常に少ない状態です。サーバーサイドレンダリング（SSR）や静的出力になっているか確認をおすすめします。';
  }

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
  const globalRobotsCombined = `${metaRobotsDirect ?? ''} ${metaGooglebot ?? ''} ${params.xRobotsTag ?? ''}`.toLowerCase();
  const hasNoIndex = /\bnoindex\b|\bnone\b/i.test(globalRobotsCombined);
  const hasSnippetRestrict = /\bnosnippet\b|\bmax-snippet\s*:\s*0\b/i.test(globalRobotsCombined);
  const hasAiBotMetaNoIndex = aiMetaDirectives.some((d) => /\bnoindex\b|\bnone\b/i.test(d));
  const isHttps = params.finalUrl.startsWith('https://');

  // Evaluate canonical validity and self-referencing match
  const normalizeComparableUrl = (raw: string): string | null => {
    try {
      const u = new URL(raw);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      const cleanPath = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, '') : '/';
      return `${u.protocol}//${u.host.toLowerCase()}${cleanPath}${u.search}`;
    } catch {
      return null;
    }
  };

  let canonicalStatus: 'pass' | 'warn' = 'warn';
  let canonicalObserved = canonical ? canonical : '未設定';
  let canonicalGuidance =
    'パラメータ付きURL等での重複評価を防ぐため、<link rel="canonical">の設定が推奨されます。';

  if (canonical) {
    const isAbsoluteCanonical = /^https?:\/\//i.test(canonical);
    const normCanonical = normalizeComparableUrl(canonical);
    const normFinal = normalizeComparableUrl(params.finalUrl);
    if (!isAbsoluteCanonical || !normCanonical) {
      canonicalStatus = 'warn';
      canonicalObserved = `${canonical}（相対パスまたは不正なURL）`;
      canonicalGuidance =
        'canonical は https:// から始まる完全な絶対URLで指定することが推奨されます。';
    } else if (normFinal && normCanonical !== normFinal) {
      canonicalStatus = 'warn';
      canonicalObserved = `別URLを指定中：${canonical}`;
      canonicalGuidance =
        '診断対象URLとは異なるURLが正規URL（canonical）に指定されています。重複ページの統合など意図的な設定でない場合、このページが検索結果から除外される原因になります。';
    } else {
      canonicalStatus = 'pass';
      canonicalObserved = canonical;
      canonicalGuidance = '診断URL自身を正規URLとして正しく宣言しています。';
    }
  }

  // Evaluate OGP completeness and og:image absolute URL format
  const ogImageIsAbsolute = ogImage ? /^https?:\/\//i.test(ogImage) : false;
  const ogpComplete = Boolean(ogTitle && ogDescription && ogImage && ogImageIsAbsolute);
  const ogpObserved = [
    `og:title=${ogTitle ? '有' : '無'}`,
    `og:description=${ogDescription ? '有' : '無'}`,
    `og:image=${ogImage ? (ogImageIsAbsolute ? '有' : '相対パス') : '無'}`,
  ].join(' / ');
  const ogpGuidance = ogpComplete
    ? 'X・LINE・Slack等でリンク共有した際にカード表示される基本タグが揃っています。'
    : ogImage && !ogImageIsAbsolute
      ? 'og:image が相対パスになっています。XやLINEのシェアカードで画像が表示されないことがあるため、https:// から始まる絶対URLにしてください。'
      : 'og:title / og:description / og:image を揃えるとSNS・チャット共有時の視認性が高まります。';

  const seoChecks: SeoCheckItem[] = [
    {
      id: 'https',
      priority: 'critical',
      category: 'index',
      label: 'HTTPS暗号化通信',
      status: isHttps ? 'pass' : 'fail',
      observed: isHttps ? 'HTTPSで配信中' : 'HTTP（非暗号化）で配信',
      guidance: isHttps
        ? '常時SSL化されています。'
        : 'HTTPSへのリダイレクト設定を推奨します。',
    },
    {
      id: 'indexability',
      priority: 'critical',
      category: 'index',
      label: 'インデックス許可（noindex未設定）',
      status: hasNoIndex ? 'fail' : hasSnippetRestrict || hasAiBotMetaNoIndex ? 'warn' : 'pass',
      observed: hasNoIndex
        ? `noindexを検出（${[metaRobots, params.xRobotsTag].filter(Boolean).join(' / ')}）`
        : hasSnippetRestrict || hasAiBotMetaNoIndex
          ? `制限指定あり（${[metaRobots, params.xRobotsTag].filter(Boolean).join(' / ')}）`
          : metaRobots || params.xRobotsTag
            ? `制限なし（${[metaRobots, params.xRobotsTag].filter(Boolean).join(' / ')}）`
            : 'noindex指定なし（インデックス許可）',
      guidance: hasNoIndex
        ? 'noindexが設定されているため、検索エンジンやAI検索に表示されません。公開ページなら解除してください。'
        : hasSnippetRestrict
          ? 'nosnippet / max-snippet:0 が指定されています。検索結果やAI概要での抜粋表示が抑制されるため意図どおりか確認してください。'
          : hasAiBotMetaNoIndex
            ? '特定のAIボット宛てにメタタグで noindex が指定されています。意図した設定かご確認ください。'
            : 'ページ単位のインデックス拒否設定は見つかりませんでした。',
    },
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
          ? 'やや長めです。検索結果では約30〜60文字で省略されることがあります。'
          : title.length < 10
            ? 'やや短めです。ページ内容が具体的に伝わる語句を含めると親切です。'
            : '適切な長さで設定されています。',
    },
    {
      id: 'h1',
      priority: 'critical',
      category: 'structure',
      label: 'H1見出し構造',
      status: h1Count === 1 ? 'pass' : h1Count === 0 ? 'fail' : 'warn',
      observed: h1Count === 0 ? 'H1なし' : `H1が${h1Count}個（H1〜H3計${headings.length}個）`,
      guidance:
        h1Count === 1
          ? '主見出しH1が1つに整理されています。'
          : h1Count === 0
            ? 'ページの主題を表す<h1>見出しがありません。検索ボットやAIの主題把握のため設置をおすすめします。'
            : '<h1>が複数存在します。ページ主題1つに絞ると階層がより明確になります。',
    },
    {
      id: 'no-js-text',
      priority: 'critical',
      category: 'structure',
      label: 'JavaScriptなしでの本文読み取り（AIボット耐性）',
      status: suspectedClientOnlySpa ? 'fail' : mainContentCharCount >= 120 ? 'pass' : 'warn',
      observed: `メイン本文 ${mainContentCharCount.toLocaleString('ja-JP')}文字（ページ全体 ${visibleCharCount.toLocaleString('ja-JP')}文字・比率 ${textToHtmlRatio}%）`,
      guidance: suspectedClientOnlySpa
        ? spaReason ?? 'SSRまたは静的HTML出力の検討をおすすめします。'
        : mainContentCharCount >= 120
          ? 'JavaScriptを実行しないクローラーでも初期HTMLからメイン本文テキストを読み取れる状態です。'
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
          ? '長めのため検索スニペットで後半が省略される場合があります（目安60〜160文字）。'
          : description.length < 50
            ? '短めです。ページの要点を60〜160文字程度でまとめると親切です。'
            : '読みやすい長さで設定されています。',
    },
    {
      id: 'canonical',
      priority: 'recommended',
      category: 'index',
      label: 'canonical（正規URL）宣言',
      status: canonicalStatus,
      observed: canonicalObserved,
      guidance: canonicalGuidance,
    },
    {
      id: 'lang-viewport',
      priority: 'recommended',
      category: 'structure',
      label: '言語宣言（lang）とモバイル対応（viewport）',
      status: htmlLang && viewport ? 'pass' : 'warn',
      observed: `lang="${htmlLang ?? '未設定'}" / viewport: ${viewport ? 'あり' : '未設定'}`,
      guidance:
        htmlLang && viewport
          ? '言語指定とモバイルビューポートが適切に設定されています。'
          : '<html lang="ja"> と <meta name="viewport"> を揃えるとモバイル表示と言語判定が安定します。',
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
      label: '構造化データ（JSON-LD / Schema.org）',
      status:
        jsonLdItems.length === 0
          ? 'warn'
          : jsonLdItems.every((i) => i.valid)
            ? 'pass'
            : 'fail',
      observed:
        jsonLdItems.length === 0
          ? '未検出'
          : `${jsonLdItems.length}件検出（${Array.from(allTypes).slice(0, 4).join(', ') || '型未指定'}）`,
      guidance:
        jsonLdItems.length === 0
          ? '必須ではありませんが、Organization / Article / FAQPage 等のJSON-LDがあるとロボットが著者や更新日を正確に解釈しやすくなります。'
          : jsonLdItems.every((i) => i.valid)
            ? '有効なJSON-LDが設置されています。'
            : '構文エラーを含むJSON-LDがあります。修正してください。',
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
      metaRobots,
      xRobotsTag: params.xRobotsTag,
      htmlLang,
      viewport,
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
}): LlmsTxtAnalysis {
  const trimmed = params.rawText.trim();
  const isHtmlFallback =
    params.found &&
    (params.contentType.toLowerCase().includes('text/html') ||
      /^<!doctype html/i.test(trimmed) ||
      /^<html[\s>]/i.test(trimmed));

  if (!params.found || isHtmlFallback) {
    return {
      url: params.url,
      found: false,
      httpStatus: params.httpStatus,
      isLikelyHtmlFallback: isHtmlFallback,
      fullTxtFound: params.fullTxtFound,
      title: null,
      summaryLine: null,
      linkCount: 0,
      byteLength: 0,
      rawSnippet: '',
      note: isHtmlFallback
        ? '/llms.txt にアクセスすると通常のHTMLページ（SPAフォールバック等）が返されました。実質的に未設置です。なお llms.txt は任意の新興規格であり必須ではありません。'
        : '未設置です。llms.txt はAIエージェント向けにサイト構造を案内する任意の新興規格（必須ではありません）ですが、ドキュメントや主要記事を整理して置くと開発者系AIから参照されやすくなります。',
    };
  }

  const lines = trimmed.replace(/\r\n/g, '\n').split('\n');
  const titleLine = lines.find((l) => /^#\s+/.test(l))?.replace(/^#\s+/, '').trim() ?? null;
  const summaryLine = lines.find((l) => /^>\s+/.test(l))?.replace(/^>\s+/, '').trim() ?? null;
  const linkMatches = trimmed.match(/\[[^\]]+\]\(https?:\/\/[^)]+\)/g) ?? [];

  return {
    url: params.url,
    found: true,
    httpStatus: params.httpStatus,
    isLikelyHtmlFallback: false,
    fullTxtFound: params.fullTxtFound,
    title: titleLine,
    summaryLine,
    linkCount: linkMatches.length,
    byteLength: new TextEncoder().encode(trimmed).byteLength,
    rawSnippet: trimmed.slice(0, 1800),
    note: titleLine
      ? `有効なMarkdown形式の llms.txt を検出しました（リンク ${linkMatches.length} 件）。`
      : 'llms.txt は設置されていますが、仕様推奨の「# サイト名」見出しが見当たりませんでした。',
  };
}

export function analyzeSitemapXml(params: {
  url: string;
  found: boolean;
  httpStatus: number | null;
  rawText: string;
  source: 'robots.txt' | 'default-path';
}): SitemapAnalysis {
  if (!params.found) {
    return {
      url: params.url,
      found: false,
      httpStatus: params.httpStatus,
      isXml: false,
      urlEntryCount: 0,
      source: params.source,
    };
  }
  const isXml = /<(?:[a-z0-9_-]+:)?(?:urlset|sitemapindex)(?:\s|>)/i.test(params.rawText);
  if (!isXml) {
    return {
      url: params.url,
      found: false,
      httpStatus: params.httpStatus,
      isXml: false,
      urlEntryCount: 0,
      source: params.source,
    };
  }
  const locMatches = params.rawText.match(/<(?:[a-z0-9_-]+:)?loc(?:\s[^>]*)?>/gi) ?? [];
  return {
    url: params.url,
    found: true,
    httpStatus: params.httpStatus,
    isXml: true,
    urlEntryCount: locMatches.length,
    source: params.source,
  };
}
