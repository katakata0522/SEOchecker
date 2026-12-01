import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isBlockedIpAddress,
  normalizeAndValidateInputUrl,
  safeExternalHref,
} from './urlSecurity.ts';
import {
  analyzeRobotsTxt,
  summarizeRobotsAccess,
  BOT_DEFINITIONS,
  extractWildcardDisallowPaths,
  generateRobotsTxt,
  getPresetBotPolicies,
} from './robotsParser.ts';
import {
  analyzeHtmlDocument,
  analyzeLlmsTxt,
  analyzeSitemapXml,
  createEmptyHtmlAnalysis,
  detectPageHtmlUnavailable,
  detectWafChallenge,
} from './htmlAnalyzer.ts';
import { getSeoCheckRationale } from './seoRationale.ts';
import {
  BOT_DETAILED_GUIDES,
  getAllMergedBotGuides,
  getBotGuideBySlug,
  getBotGuideByUserAgent,
  getBotGuideHref,
} from './botGuides.ts';
import {
  GLOSSARY_ENTRIES,
  getGlossaryEntry,
  tokenizeTextWithGlossary,
} from './glossary.ts';
import {
  buildPlainSummary,
  compareReports,
  generateHandoffMemo,
  generateInspectionMarkdown,
  generateJsonLdSnippet,
  generateLlmsTxt,
  generateMetaTagsSnippet,
  generateSpaFixPrompt,
  recommendGeneratorTab,
  SAMPLE_REPORTS,
} from './generators.ts';
import {
  buildPriorityActions,
  buildThresholdMetrics,
  splitAndSortSeoChecks,
} from './reportVisuals.ts';
import {
  buildLiveReinspectShareUrl,
  buildPdfDocumentTitle,
  buildShareSummaryText,
  buildSnapshotShareUrl,
  buildSocialShareLinks,
  decodeReportSnapshot,
  encodeReportSnapshot,
  extractShareTokenFromHash,
} from './reportShare.ts';

test('SSRF URL guard accepts public URLs and rejects private, loopback, metadata, and non-HTTP schemes', () => {
  const valid1 = normalizeAndValidateInputUrl('example.com/blog');
  assert.equal(valid1.ok, true);
  assert.equal(valid1.normalizedUrl, 'https://example.com/blog');

  const valid2 = normalizeAndValidateInputUrl('https://docs.example.jp/page#section');
  assert.equal(valid2.ok, true);
  assert.equal(valid2.normalizedUrl, 'https://docs.example.jp/page');

  const blockedInputs = [
    '',
    'http://localhost:3000',
    'http://127.0.0.1/admin',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/',
    'http://172.16.5.10/',
    'http://192.168.1.1/',
    'http://[::1]/',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'https://user:pass@example.com/',
    'https://example.com:8443/',
    'http://metadata.google.internal/',
  ];

  for (const input of blockedInputs) {
    const res = normalizeAndValidateInputUrl(input);
    assert.equal(res.ok, false, `Expected "${input}" to be rejected`);
  }

  // IPv4-mapped IPv6 and ULA / link-local IPv6
  assert.equal(isBlockedIpAddress('::ffff:127.0.0.1'), true);
  assert.equal(isBlockedIpAddress('::ffff:169.254.169.254'), true);
  assert.equal(isBlockedIpAddress('fe80::1'), true);
  assert.equal(isBlockedIpAddress('fc00::1'), true);
  assert.equal(isBlockedIpAddress('93.184.216.34'), false);

  // External link sanitization
  assert.equal(safeExternalHref('https://example.com/a'), 'https://example.com/a');
  assert.equal(safeExternalHref('javascript:alert(1)'), null);
  assert.equal(safeExternalHref('data:text/html,hi'), null);
});

test('robots.txt parser covers 13 official bots including user-triggered fetchers using RFC 9309 specificity', () => {
  assert.equal(BOT_DEFINITIONS.length, 13);

  const raw = `
User-agent: *
Allow: /
Disallow: /private/

User-agent: GPTBot
Disallow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: PerplexityBot
Disallow: /

User-agent: Perplexity-User
Disallow: /

Sitemap: https://example.com/sitemap.xml
`;

  const result = analyzeRobotsTxt({
    robotsUrl: 'https://example.com/robots.txt',
    found: true,
    httpStatus: 200,
    error: null,
    rawText: raw,
    targetPath: '/article/seo',
  });

  assert.equal(result.bots.length, 13);
  const byUa = new Map(result.bots.map((b) => [b.userAgent, b]));
  assert.equal(byUa.get('Googlebot')?.status, 'allowed');
  assert.equal(byUa.get('OAI-SearchBot')?.status, 'allowed');
  assert.equal(byUa.get('ChatGPT-User')?.status, 'allowed');
  assert.equal(byUa.get('Claude-User')?.status, 'allowed');
  assert.equal(byUa.get('Perplexity-User')?.status, 'blocked');
  assert.equal(byUa.get('GPTBot')?.status, 'blocked');
  assert.equal(byUa.get('PerplexityBot')?.status, 'blocked');
  assert.equal(result.summary.aiUserTotal, 3);
  assert.equal(result.summary.aiUserAllowed, 2);
  assert.equal(result.summary.hasAccidentalAiSearchBlock, true);
  assert.deepEqual(result.sitemaps, ['https://example.com/sitemap.xml']);

  // Specific path disallow on /private/secret
  const privateCheck = analyzeRobotsTxt({
    robotsUrl: 'https://example.com/robots.txt',
    found: true,
    httpStatus: 200,
    error: null,
    rawText: raw,
    targetPath: '/private/secret',
  });
  const privGoogle = privateCheck.bots.find((b) => b.userAgent === 'Googlebot');
  assert.equal(privGoogle?.status, 'blocked');
});

test('HTML analyzer splits Critical (5) vs Recommended (5) SEO checks and detects SPA shells', () => {
  const richHtml = `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CrawlLens 技術ガイド：検索エンジンとAIクローラー対応の基本</title>
  <meta name="description" content="SEOの基礎項目とAI検索クローラーの制御、構造化データ、JavaScript非依存のHTML出力を詳しく解説します。" />
  <link rel="canonical" href="https://example.com/guide" />
  <meta property="og:title" content="CrawlLens 技術ガイド" />
  <meta property="og:type" content="article" />
  <meta property="og:url" content="https://example.com/guide" />
  <meta property="og:description" content="技術ガイド概要" />
  <meta property="og:image" content="https://example.com/og.png" />
  <script type="application/ld+json">
    {"@context":"https://schema.org","@type":"Article","headline":"技術ガイド","author":{"@type":"Person","name":"山田太郎"},"datePublished":"2026-01-10","dateModified":"2026-11-01"}
  </script>
</head>
<body>
  <main>
    <h1>検索エンジンとAIクローラー対応の基本</h1>
    <h2>robots.txtの分離設計</h2>
    <p>${'これはクローラーがJavaScriptなしで読み取れる十分な本文テキストです。'.repeat(15)}</p>
    <img src="/a.png" alt="図解" />
    <img src="/b.png" />
  </main>
</body>
</html>`;

  const analyzed = analyzeHtmlDocument({
    html: richHtml,
    finalUrl: 'https://example.com/guide',
    xRobotsTag: null,
  });

  assert.equal(analyzed.seoSummary.fail, 0);
  assert.equal(analyzed.seoSummary.pass, 10);
  assert.equal(analyzed.seoSummary.criticalTotal, 5);
  assert.equal(analyzed.seoSummary.criticalPass, 5);
  assert.equal(analyzed.seoSummary.criticalIssues, 0);
  assert.equal(analyzed.seoSummary.recommendedTotal, 5);
  assert.equal(analyzed.seoSummary.recommendedPass, 5);
  assert.equal(analyzed.jsonLd.count, 1);
  assert.deepEqual(analyzed.jsonLd.detectedTypes, ['Article']);
  assert.equal(analyzed.jsonLd.items[0].hasAuthor, true);
  assert.equal(analyzed.meta.imageTotal, 2);
  assert.equal(analyzed.meta.imageMissingAlt, 1);
  assert.equal(analyzed.rawText.suspectedClientOnlySpa, false);

  const spaHtml = `<!doctype html>
<html><head><title>App</title></head>
<body>
  <div id="root"></div>
  <script src="/assets/vendor.js"></script>
  <script src="/assets/app.js"></script>
</body></html>`;

  const spaAnalyzed = analyzeHtmlDocument({
    html: spaHtml,
    finalUrl: 'https://spa.example.com/',
    xRobotsTag: 'noindex',
  });

  assert.equal(spaAnalyzed.rawText.suspectedClientOnlySpa, true);
  assert.ok(spaAnalyzed.seoSummary.criticalIssues >= 3);
  const indexCheck = spaAnalyzed.seoChecks.find((c) => c.id === 'indexability');
  assert.equal(indexCheck?.status, 'fail');
  assert.equal(indexCheck?.priority, 'critical');
});

test('HTML unavailability guard handles WAF 403, HTTP 404, non-HTML PDF, and valid HTML accurately', () => {
  const waf = detectPageHtmlUnavailable({
    httpStatus: 403,
    contentType: 'text/html',
    html: '<html><title>Just a moment...</title></html>',
    headers: { server: 'cloudflare' },
  });
  assert.equal(waf.wafBlocked, true);
  assert.equal(waf.unavailable, true);

  const notFound = detectPageHtmlUnavailable({
    httpStatus: 404,
    contentType: 'text/html',
    html: '<html><body>Not Found</body></html>',
  });
  assert.equal(notFound.wafBlocked, false);
  assert.equal(notFound.unavailable, true);
  assert.ok(notFound.reason?.includes('HTTP 404'));

  const pdf = detectPageHtmlUnavailable({
    httpStatus: 200,
    contentType: 'application/pdf',
    html: '%PDF-1.7 ...',
  });
  assert.equal(pdf.unavailable, true);
  assert.ok(pdf.reason?.includes('application/pdf'));

  const ok = detectPageHtmlUnavailable({
    httpStatus: 200,
    contentType: 'text/html; charset=utf-8',
    html: '<!doctype html><html><body>Hello</body></html>',
  });
  assert.equal(ok.unavailable, false);

  const empty = createEmptyHtmlAnalysis();
  assert.equal(empty.seoChecks.length, 0);
  assert.equal(empty.seoSummary.total, 0);
});

test('llms.txt, sitemap.xml HTML fallback guard, and WAF detection classify responses accurately', () => {
  const validLlms = analyzeLlmsTxt({
    url: 'https://example.com/llms.txt',
    found: true,
    httpStatus: 200,
    contentType: 'text/plain; charset=utf-8',
    rawText: '# Example Docs\n\n> 公式ドキュメント集\n\n- [はじめに](https://example.com/start): 概要',
    fullTxtFound: false,
  });
  assert.equal(validLlms.found, true);
  assert.equal(validLlms.title, 'Example Docs');
  assert.equal(validLlms.linkCount, 1);

  const htmlFallbackLlms = analyzeLlmsTxt({
    url: 'https://example.com/llms.txt',
    found: true,
    httpStatus: 200,
    contentType: 'text/html',
    rawText: '<!doctype html><html><body>SPA Home</body></html>',
    fullTxtFound: false,
  });
  assert.equal(htmlFallbackLlms.found, false);
  assert.equal(htmlFallbackLlms.isLikelyHtmlFallback, true);

  const sitemap = analyzeSitemapXml({
    url: 'https://example.com/sitemap.xml',
    found: true,
    httpStatus: 200,
    rawText: '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc></url><url><loc>https://example.com/about</loc></url></urlset>',
    source: 'robots.txt',
  });
  assert.equal(sitemap.found, true);
  assert.equal(sitemap.isXml, true);
  assert.equal(sitemap.urlEntryCount, 2);

  // SPA returning HTTP 200 HTML for /sitemap.xml must NOT be marked as found
  const htmlFallbackSitemap = analyzeSitemapXml({
    url: 'https://spa.example.com/sitemap.xml',
    found: true,
    httpStatus: 200,
    rawText: '<!doctype html><html><body>App Shell</body></html>',
    source: 'default-path',
  });
  assert.equal(htmlFallbackSitemap.found, false);
  assert.equal(htmlFallbackSitemap.isXml, false);

  const wafMsg = detectWafChallenge(403, '<html><title>Just a moment...</title></html>', {
    server: 'cloudflare',
  });
  assert.ok(wafMsg && wafMsg.includes('WAF'));
});

test('buildPlainSummary, code generators, and Markdown export reflect 13-bot and Critical/Recommended updates', () => {
  const okSummary = buildPlainSummary(SAMPLE_REPORTS.healthy);
  assert.equal(okSummary.tone, 'ok');

  const failSummary = buildPlainSummary(SAMPLE_REPORTS['blocked-spa']);
  assert.equal(failSummary.tone, 'fail');

  const unavailableSummary = buildPlainSummary({
    ...SAMPLE_REPORTS.healthy,
    htmlUnavailable: true,
    htmlUnavailableReason: 'HTTP 404のためスキップしました。',
  });
  assert.equal(unavailableSummary.tone, 'info');

  const robotsText = generateRobotsTxt({
    preset: 'block-training-allow-search',
    botPolicies: getPresetBotPolicies('block-training-allow-search'),
    disallowPaths: ['/admin/'],
    sitemapUrl: 'https://example.com/sitemap.xml',
  });
  assert.ok(robotsText.includes('User-agent: OAI-SearchBot\nAllow: /'));
  assert.ok(robotsText.includes('User-agent: ChatGPT-User\nAllow: /'));
  assert.ok(robotsText.includes('User-agent: GPTBot\nDisallow: /'));
  assert.ok(robotsText.includes('Disallow: /admin/'));
  assert.ok(robotsText.includes('Sitemap: https://example.com/sitemap.xml'));

  const llmsText = generateLlmsTxt({
    siteName: 'My Tool',
    siteSummary: 'SEOとAI検索のチェックサイト',
    siteOrigin: 'https://mytool.jp',
    pages: [{ title: 'ガイド', url: '/guide', description: '使い方' }],
  });
  assert.ok(llmsText.includes('# My Tool'));
  assert.ok(llmsText.includes('https://mytool.jp/guide'));

  const jsonLd = generateJsonLdSnippet({
    template: 'FAQPage',
    siteName: 'My Tool',
    siteUrl: 'https://mytool.jp/',
    logoUrl: '',
    articleHeadline: '',
    articleDescription: '',
    articleImageUrl: '',
    authorName: '',
    datePublished: '2026-11-28',
    dateModified: '2026-11-28',
    productName: '',
    productDescription: '',
    productImageUrl: '',
    productPrice: '',
    productCurrency: 'JPY',
    productAvailability: 'InStock',
    breadcrumbs: [],
    faqs: [{ question: '無料ですか？', answer: 'はい、登録不要で無料です。' }],
  });
  assert.ok(jsonLd.includes('"@type": "FAQPage"'));
  assert.ok(jsonLd.includes('無料ですか？'));

  const md = generateInspectionMarkdown(SAMPLE_REPORTS.healthy);
  assert.ok(md.includes('OAI-SearchBot'));
  assert.ok(md.includes('ChatGPT-User'));
  assert.ok(md.includes('基本チェック'));
  assert.ok(md.includes('補助チェック'));
});

test('Edge cases: UTF-8 BOM robots.txt, repeated wildcards, uppercase meta/googlebot noindex, and JSON-LD charset', () => {
  const bomRobots = '\uFEFFUser-agent: GPTBot\nDisallow: /****secret****\n';
  const res = analyzeRobotsTxt({
    robotsUrl: 'https://example.com/robots.txt',
    found: true,
    httpStatus: 200,
    error: null,
    rawText: bomRobots,
    targetPath: '/my-secret-page',
  });
  const gpt = res.bots.find((b) => b.userAgent === 'GPTBot');
  assert.equal(gpt?.status, 'blocked');

  const upperHtml = `<!doctype html>
<html lang="ja">
<head>
  <title>大文字メタタグテストページ検証用タイトル</title>
  <META NAME="DESCRIPTION" CONTENT="${'大文字属性でも正しく抽出される説明文です。'.repeat(3)}">
  <META NAME="GOOGLEBOT" CONTENT="NOINDEX">
  <LINK REL="CANONICAL" HREF="https://example.com/upper">
  <META NAME="VIEWPORT" CONTENT="width=device-width, initial-scale=1">
  <META PROPERTY="OG:TITLE" CONTENT="OGタイトル">
  <META PROPERTY="OG:DESCRIPTION" CONTENT="OG説明">
  <META PROPERTY="OG:IMAGE" CONTENT="https://example.com/og.png">
  <script type="application/ld+json; charset=utf-8">{"@context":"https://schema.org","@type":"Organization","name":"TestOrg"}</script>
</head>
<body><h1>テスト見出し</h1><p>${'本文テキストが十分に含まれているテストページです。'.repeat(8)}</p></body>
</html>`;

  const analyzed = analyzeHtmlDocument({
    html: upperHtml,
    finalUrl: 'https://example.com/upper',
    xRobotsTag: null,
  });

  assert.equal(analyzed.meta.canonical, 'https://example.com/upper');
  assert.equal(analyzed.meta.ogTitle, 'OGタイトル');
  assert.equal(analyzed.jsonLd.validCount, 1);
  assert.deepEqual(analyzed.jsonLd.detectedTypes, ['Organization']);
  const indexCheck = analyzed.seoChecks.find((c) => c.id === 'indexability');
  assert.equal(indexCheck?.status, 'warn');
  assert.match(indexCheck!.guidance, /googlebot/i);
});

test('compareReports tracks improvements/regressions/bot flips and generateHandoffMemo outputs clear action items', () => {
  // Compare blocked-spa -> healthy (major improvement across SEO, bots, llms.txt, JSON-LD)
  const before = { ...SAMPLE_REPORTS['blocked-spa'], finalUrl: SAMPLE_REPORTS.healthy.finalUrl,
    llmsTxt: { ...SAMPLE_REPORTS.healthy.llmsTxt, state: 'missing' as const, found: false, httpStatus: 404 } };
  const diff = compareReports(before, SAMPLE_REPORTS.healthy);
  assert.equal(diff.hasChanges, true);
  assert.ok(diff.improvedSeo.length >= 6);
  assert.equal(diff.regressedSeo.length, 0);
  assert.equal(diff.llmsChange, 'added');
  assert.equal(diff.jsonLdDelta, 2);
  assert.ok(diff.botChanges.some((b) => b.userAgent === 'OAI-SearchBot' && b.to === 'allowed'));
  assert.ok(diff.botChanges.some((b) => b.userAgent === 'ClaudeBot' && b.to === 'blocked'));

  // Comparing identical reports reports no changes
  const noDiff = compareReports(SAMPLE_REPORTS.healthy, SAMPLE_REPORTS.healthy);
  assert.equal(noDiff.hasChanges, false);
  assert.equal(noDiff.improvedSeo.length, 0);
  assert.equal(noDiff.botChanges.length, 0);

  // Handoff memo for blocked-spa calls out blocked AI search bots and critical issues clearly
  const issueMemo = generateHandoffMemo(SAMPLE_REPORTS['blocked-spa']);
  assert.ok(issueMemo.includes('【SEO・AI検索クローラー設定の確認依頼】'));
  assert.ok(issueMemo.includes('OAI-SearchBot'));
  assert.ok(issueMemo.includes('PerplexityBot'));
  assert.ok(issueMemo.includes('H1見出し構造'));
  assert.ok(issueMemo.includes('検索順位やAI引用を保証するものではありません'));

  // Handoff memo for healthy report states no critical issues found
  const healthyMemo = generateHandoffMemo(SAMPLE_REPORTS.healthy);
  assert.ok(healthyMemo.includes('確認できた基本項目と検索巡回の指定に、優先して見直す項目はありません'));
});

test('Hardened edge cases: multi-tag meta robots, content="none", JSON-LD null, expanded IPv6/NAT64, and namespaced sitemap', () => {
  // Multiple <meta name="robots"> tags where second tag carries noindex (common in WordPress)
  const multiRobotsHtml = `<!doctype html><html lang="ja"><head>
    <title>複数robotsメタ検証ページ</title>
    <meta name="robots" content="max-image-preview:large" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="og:title" content="Fallback OGP Title" />
    <script type="application/ld+json">null</script>
  </head><body><h1>複数robotsメタ検証</h1><p>${'テスト本文です。'.repeat(25)}</p></body></html>`;

  const multi = analyzeHtmlDocument({
    html: multiRobotsHtml,
    finalUrl: 'https://example.com/wp',
    xRobotsTag: null,
  });
  assert.equal(multi.seoChecks.find((c) => c.id === 'indexability')?.status, 'fail');
  assert.equal(multi.meta.ogTitle, 'Fallback OGP Title');
  assert.equal(multi.jsonLd.validCount, 0);
  assert.equal(multi.seoChecks.find((c) => c.id === 'structured-data')?.status, 'fail');

  // <meta name="robots" content="none"> must also be treated as noindex
  const noneHtml = `<!doctype html><html lang="ja"><head>
    <title>noneディレクティブ検証ページ</title>
    <meta name="robots" content="none" />
  </head><body><h1>検証</h1><p>${'テスト本文です。'.repeat(25)}</p></body></html>`;
  const noneAnalyzed = analyzeHtmlDocument({
    html: noneHtml,
    finalUrl: 'https://example.com/none',
    xRobotsTag: null,
  });
  assert.equal(noneAnalyzed.seoChecks.find((c) => c.id === 'indexability')?.status, 'fail');

  // Expanded IPv4-mapped IPv6 and NAT64 loopback addresses must be blocked
  assert.equal(isBlockedIpAddress('0:0:0:0:0:ffff:7f00:1'), true);
  assert.equal(isBlockedIpAddress('0:0:0:0:0:ffff:127.0.0.1'), true);
  assert.equal(isBlockedIpAddress('64:ff9b::127.0.0.1'), true);
  assert.equal(isBlockedIpAddress('64:ff9b::a9fe:a9fe'), true);
  assert.equal(isBlockedIpAddress('2001:db8::1'), true);
  assert.equal(isBlockedIpAddress('2606:2800:220:1:248:1893:25c8:1946'), false);

  // Namespaced sitemap <sm:loc> entries must be counted
  const nsSitemap = analyzeSitemapXml({
    url: 'https://example.com/sitemap.xml',
    found: true,
    httpStatus: 200,
    rawText:
      '<?xml version="1.0"?><sm:urlset xmlns:sm="http://www.sitemaps.org/schemas/sitemap/0.9"><sm:url><sm:loc>https://example.com/a</sm:loc></sm:url><sm:url><sm:loc>https://example.com/b</sm:loc></sm:url></sm:urlset>',
    source: 'default-path',
  });
  assert.equal(nsSitemap.found, true);
  assert.equal(nsSitemap.urlEntryCount, 2);
});

test('Expert SEO fixes: canonical mismatch, SPA chrome-only false-green, relative og:image, robots inheritance, and new generators', () => {
  // 1. Canonical pointing to a different URL must WARN (not false-green OK)
  const badCanonicalHtml = `<!doctype html><html lang="ja"><head>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>記事詳細ページ：正規URLの不一致テスト</title>
    <meta name="description" content="${'検索エンジン向けの十分な長さの説明文を設定しています。'.repeat(3)}" />
    <link rel="canonical" href="https://example.com/" />
    <meta property="og:title" content="OGタイトル" />
    <meta property="og:description" content="OG説明" />
    <meta property="og:image" content="/images/relative-og.png" />
    <meta name="robots" content="nosnippet" />
  </head><body><main><h1>正規URLテスト</h1><p>${'十分なメイン本文テキストがあります。'.repeat(15)}</p></main></body></html>`;

  const analyzed = analyzeHtmlDocument({
    html: badCanonicalHtml,
    finalUrl: 'https://example.com/articles/123',
    xRobotsTag: null,
  });
  assert.equal(analyzed.seoChecks.find((c) => c.id === 'canonical')?.status, 'warn');
  assert.equal(analyzed.seoChecks.find((c) => c.id === 'ogp')?.status, 'warn');
  assert.equal(analyzed.seoChecks.find((c) => c.id === 'indexability')?.status, 'warn');

  // 2. SPA with bulky header/footer chrome (>150 chars) but empty <main> must be detected as SPA
  const chromeSpaHtml = `<!doctype html><html lang="ja"><head>
    <title>SPAショップ商品ページ検証用</title>
  </head><body>
    <header><nav>${'ナビゲーション項目メニュー会社概要お問い合わせ利用規約プライバシーポリシー'.repeat(5)}</nav></header>
    <main><div id="root"></div></main>
    <footer>Copyright Example Inc. All rights reserved.</footer>
    <script src="/bundle.js"></script><script src="/vendor.js"></script>
  </body></html>`;

  const spaCheck = analyzeHtmlDocument({
    html: chromeSpaHtml,
    finalUrl: 'https://shop.example.com/item/1',
    xRobotsTag: null,
  });
  assert.equal(spaCheck.rawText.suspectedClientOnlySpa, true);
  assert.equal(spaCheck.seoChecks.find((c) => c.id === 'no-js-text')?.status, 'fail');

  // 3. robots.txt inheritance preserves existing wildcard Disallow paths & omits tool branding by default
  const existingRobots = `User-agent: *\nDisallow: /wp-admin/\nDisallow: /cart/\n\nUser-agent: GPTBot\nDisallow: /\n`;
  assert.deepEqual(extractWildcardDisallowPaths(existingRobots), ['/wp-admin/', '/cart/']);
  const cleanGenerated = generateRobotsTxt({
    preset: 'block-training-allow-search',
    botPolicies: getPresetBotPolicies('block-training-allow-search'),
    disallowPaths: ['/wp-admin/', '/cart/'],
    sitemapUrl: 'https://example.com/sitemap.xml',
    includeComments: false,
  });
  assert.equal(cleanGenerated.includes('CrawlLens'), false);
  assert.ok(cleanGenerated.includes('Disallow: /wp-admin/'));
  assert.ok(cleanGenerated.includes('Disallow: /cart/'));

  // 4. Meta tag generator and Product / BreadcrumbList JSON-LD generators
  const metaHtml = generateMetaTagsSnippet({
    title: 'テストページ',
    description: 'テスト説明文です',
    canonicalUrl: 'https://example.com/test',
    ogImageUrl: 'https://example.com/og.jpg',
    siteName: 'テストサイト',
    twitterCard: 'summary_large_image',
  });
  assert.ok(metaHtml.includes('<link rel="canonical" href="https://example.com/test" />'));
  assert.ok(metaHtml.includes('property="og:image" content="https://example.com/og.jpg"'));

  const productLd = generateJsonLdSnippet({
    template: 'Product',
    siteName: 'Shop Demo',
    siteUrl: 'https://shop.example.jp/products/desk',
    logoUrl: '',
    articleHeadline: '',
    articleDescription: '',
    articleImageUrl: '',
    authorName: '',
    datePublished: '2026-11-29',
    dateModified: '2026-11-29',
    productName: '木製デスク',
    productDescription: '天然木のデスク',
    productImageUrl: 'https://shop.example.jp/desk.jpg',
    productPrice: '49,800',
    productCurrency: 'JPY',
    productAvailability: 'InStock',
    breadcrumbs: [],
    faqs: [],
  });
  assert.ok(productLd.includes('"@type": "Product"'));
  assert.ok(productLd.includes('"price": "49800"'));

  const crumbLd = generateJsonLdSnippet({
    template: 'BreadcrumbList',
    siteName: 'Shop Demo',
    siteUrl: 'https://shop.example.jp/products/desk',
    logoUrl: '',
    articleHeadline: '',
    articleDescription: '',
    articleImageUrl: '',
    authorName: '',
    datePublished: '2026-11-29',
    dateModified: '2026-11-29',
    productName: '',
    productDescription: '',
    productImageUrl: '',
    productPrice: '',
    productCurrency: 'JPY',
    productAvailability: 'InStock',
    breadcrumbs: [
      { name: 'ホーム', url: 'https://shop.example.jp/' },
      { name: '商品', url: 'https://shop.example.jp/products/' },
    ],
    faqs: [],
  });
  assert.ok(crumbLd.includes('"@type": "BreadcrumbList"'));

  // 5. Smart tab recommendation routes meta issues to 'meta' and AI search blocks to 'robots'
  assert.equal(recommendGeneratorTab(SAMPLE_REPORTS['blocked-spa']).tab, 'robots');
  const metaIssueReport = {
    ...SAMPLE_REPORTS.healthy,
    seoChecks: SAMPLE_REPORTS.healthy.seoChecks.map((c) =>
      c.id === 'ogp' ? { ...c, status: 'warn' as const } : c
    ),
  };
  assert.equal(recommendGeneratorTab(metaIssueReport).tab, 'meta');
});

test('getSeoCheckRationale returns status-accurate reasons and official Google/SQEG citations for all 10 SEO checks', () => {
  // All 10 checks in healthy sample report (pass)
  assert.equal(SAMPLE_REPORTS.healthy.seoChecks.length, 10);
  let hasGoogleDocs = false;
  let hasQualityGuidelines = false;

  for (const check of SAMPLE_REPORTS.healthy.seoChecks) {
    const rationale = getSeoCheckRationale(check);
    assert.equal(rationale.checkId, check.id);
    assert.equal(rationale.status, 'pass');
    assert.ok(rationale.verdictSummary.includes('OK（pass）'), `Expected pass verdict for ${check.id}`);
    assert.ok(rationale.criteriaRule.length >= 10);
    assert.equal(rationale.detailedExplanation, check.guidance);
    assert.ok(rationale.citations.length >= 1);
    for (const cite of rationale.citations) {
      assert.ok(cite.url.startsWith('https://'), `Invalid citation URL for ${check.id}`);
      assert.ok(cite.quote.length >= 20);
      if (cite.sourceType === 'google-docs') hasGoogleDocs = true;
      if (cite.sourceType === 'quality-guidelines') hasQualityGuidelines = true;
    }
  }
  assert.equal(hasGoogleDocs, true);
  assert.equal(hasQualityGuidelines, true);

  // Blocked-SPA sample checks (fail + warn + pass)
  const h1Fail = SAMPLE_REPORTS['blocked-spa'].seoChecks.find((c) => c.id === 'h1')!;
  const h1Rationale = getSeoCheckRationale(h1Fail);
  assert.ok(h1Rationale.verdictSummary.includes('確認推奨（warn）'));

  const spaFail = SAMPLE_REPORTS['blocked-spa'].seoChecks.find((c) => c.id === 'no-js-text')!;
  const spaRationale = getSeoCheckRationale(spaFail);
  assert.ok(spaRationale.verdictSummary.includes('要対応（fail）'));
  assert.ok(spaRationale.citations.some((c) => c.sourceType === 'quality-guidelines'));

  // Sub-cases: canonical mismatch vs relative og:image vs nosnippet vs invalid JSON-LD
  const canonicalMismatch = getSeoCheckRationale({
    id: 'canonical',
    priority: 'recommended',
    category: 'index',
    label: 'canonical（正規URL）宣言',
    status: 'warn',
    observed: '別URLを指定中：https://example.com/',
    guidance: '',
  });
  assert.ok(canonicalMismatch.verdictSummary.includes('別URLを指定中：https://example.com/'));

  const relativeOg = getSeoCheckRationale({
    id: 'ogp',
    priority: 'recommended',
    category: 'social',
    label: 'OGP・SNS共有メタデータ',
    status: 'warn',
    observed: 'og:title=有 / og:description=有 / og:image=相対パス',
    guidance: '',
  });
  assert.ok(relativeOg.verdictSummary.includes('相対パス'));

  const nosnippetWarn = getSeoCheckRationale({
    id: 'indexability',
    priority: 'critical',
    category: 'index',
    label: 'インデックス許可（noindex未設定）',
    status: 'warn',
    observed: '制限指定あり（nosnippet）',
    guidance: '',
  });
  assert.ok(nosnippetWarn.verdictSummary.includes('nosnippet'));

  const invalidJsonLd = getSeoCheckRationale({
    id: 'structured-data',
    priority: 'recommended',
    category: 'structure',
    label: '構造化データ（JSON-LD / Schema.org）',
    status: 'fail',
    observed: 'JSON-LD 1件（構文エラー）',
    guidance: 'JSONの構文を確認してください。',
  });
  assert.ok(invalidJsonLd.verdictSummary.includes('構文エラー'));

  // Regression: 70-char title (previously missed by [6-9][6-9] regex!) must clearly say >65 chars
  const long70Title = getSeoCheckRationale({
    id: 'title',
    priority: 'critical',
    category: 'meta',
    label: 'titleタグの設定と長さ',
    status: 'warn',
    observed: '70文字「長いタイトルのテスト…」',
    guidance: '',
  });
  assert.match(long70Title.verdictSummary, /70文字/);
  assert.match(long70Title.criteriaRule, /65文字はCrawlLensの編集目安/);

  // Honest summary formatting: summaries should not be wrapped in fake verbatim 「...」 marks
  for (const check of SAMPLE_REPORTS.healthy.seoChecks) {
    const rationale = getSeoCheckRationale(check);
    for (const cite of rationale.citations) {
      assert.ok(!cite.quote.startsWith('「'), `Avoid fake verbatim quotes on ${check.id}`);
    }
  }
});

test('robots policy editing keeps existing exceptions, other agents, and sitemap declarations', () => {
  const source = ['# retained comment', 'User-agent: *', 'Disallow: /archives/', 'Allow: /archives/guide',
    'User-agent: ArchiveBot', 'Disallow: /vault', 'Sitemap: https://example.com/a.xml', 'Sitemap: https://example.com/b.xml'].join('\n');
  const config = { preset: 'custom' as const, existingText: source, botPolicies: {},
    disallowPaths: ['/archives/'], sitemapUrl: 'https://example.com/a.xml' };
  assert.equal(generateRobotsTxt(config), source);
  const changed = generateRobotsTxt({ ...config, botPolicies: getPresetBotPolicies('block-training-allow-search') });
  const decision = (text: string, agent: string, path: string) => analyzeRobotsTxt({
    found: true, robotsUrl: 'https://example.com/robots.txt', httpStatus: 200, error: null,
    rawText: text, targetPath: path,
  }).bots.find(b => b.userAgent === agent)!.status;
  for (const agent of ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot']) {
    assert.equal(decision(changed, agent, '/archives/report'), 'blocked');
    assert.equal(decision(changed, agent, '/archives/guide'), 'allowed');
    const closed = generateRobotsTxt({ ...config, existingText: '', disallowPaths: ['/'], botPolicies: getPresetBotPolicies('allow-all') });
    assert.equal(decision(closed, agent, '/catalog'), 'blocked');
  }
  for (const retained of ['# retained comment', 'User-agent: ArchiveBot', 'Disallow: /vault', '/a.xml', '/b.xml']) assert.ok(changed.includes(retained));
  const training = 'User-agent: __usage_ai-training\rDisallow: /\r';
  assert.equal(decision(training, 'ClaudeBot', '/'), 'blocked');
  assert.equal(decision(training + 'User-agent: ClaudeBot\rAllow: /\r', 'ClaudeBot', '/'), 'allowed');
  assert.equal(decision(training, 'Google-Extended', '/'), 'unspecified');
  assert.equal(decision('User-agent: *\nDisallow: /\nUser-agent: __usage_ai-training\nAllow: /', 'ClaudeBot', '/'), 'blocked');
  for (const [rule, path] of [['/古文/', '/%E5%8F%A4%E6%96%87/本文'], ['/catalog', '/%63atalog']]) {
    assert.equal(decision('User-agent: Googlebot/1.2\rDisallow: ' + rule, 'Googlebot', path), 'blocked');
  }
  assert.notEqual(decision('User-agent: *\nDisallow: /a/b', 'Googlebot', '/a%2Fb'), 'blocked');
});

test('directive scope and preview limits survive recommendations, handoff and Markdown', () => {
  for (const [rules, header, expected] of [
    ['max-image-preview:none', null, 'pass'], ['index', 'bingbot: noindex', 'warn'],
    ['none', null, 'fail'], ['index', 'noindex', 'fail'], ['max-snippet:0', null, 'warn'],
  ] as const) {
    const analysis = analyzeHtmlDocument({ html: '<meta name="robots" content="' + rules + '">',
      finalUrl: 'https://example.com/', xRobotsTag: header });
    const result = analysis.seoChecks.find(c => c.id === 'indexability')!;
    assert.equal(result.status, expected);
    const report = { ...SAMPLE_REPORTS.healthy, seoChecks: [result] };
    assert.equal(buildPriorityActions(report).some(a => a.id === 'seo-indexability'), expected !== 'pass');
    assert.ok(generateInspectionMarkdown(report).includes(result.observed));
    if (header?.startsWith('bingbot')) assert.match(generateHandoffMemo(report), /bingbot 宛て/);
  }
});

test('initial HTML measurements separate document facts from editorial checks and unmeasured transport', () => {
  const url = 'https://example.com/catalog';
  const html = '<html lang="ja"><head><base href="/guide/"><link rel="canonical" href="book"><meta name="viewport" content="width=1300"></head>' +
    '<body><main><article><h1></h1><noscript>' + '文'.repeat(70) + '</noscript><p hidden>非表示</p></article></main></body></html>';
  const a = analyzeHtmlDocument({ html, finalUrl: url, xRobotsTag: null, manual: true });
  const status = (id: string) => a.seoChecks.find(c => c.id === id)!.status;
  assert.equal(a.rawText.mainContentCharCount, 70);
  assert.equal(a.rawText.suspectedClientOnlySpa, false);
  assert.equal(a.meta.resolvedCanonical, 'https://example.com/guide/book');
  assert.equal(status('https'), 'info');
  assert.equal(a.seoSummary.criticalTotal, 4);
  assert.equal(status('h1'), 'warn');
  assert.equal(status('lang-viewport'), 'warn');
  assert.equal(analyzeHtmlDocument({ html: '<link rel="canonical" href="https://example.com/catalog/">', finalUrl: url, xRobotsTag: null })
    .seoChecks.find(c => c.id === 'canonical')!.status, 'warn');
  for (const [html, expected, id] of [
    ['<script type="application/ld+json">{}</script>', 'warn', 'structured-data'],
    ['<div itemscope itemtype="https://schema.org/Book"></div>', 'info', 'structured-data'],
    ['<div vocab="https://schema.org/" typeof="Book"></div>', 'info', 'structured-data'],
    ['<meta property="og:title" content="本"><meta property="og:type" content="book"><meta property="og:image" content="https://example.com/a.jpg"><meta property="og:url" content="https://example.com/book">', 'pass', 'ogp'],
  ]) assert.equal(analyzeHtmlDocument({html, finalUrl: url, xRobotsTag: null}).seoChecks.find(c => c.id === id)!.status, expected);
});

test('structured data and meta generators output only supplied dates, authors, prices, and URLs', () => {
  const config = {
    template: 'Article' as const, siteUrl: '', siteName: '', logoUrl: '', articleHeadline: '資料案内',
    articleDescription: '', articleImageUrl: '', authorName: '', datePublished: '', dateModified: '',
    productName: '資料集', productDescription: '', productImageUrl: '', productPrice: '',
    productCurrency: 'JPY', productAvailability: '' as const, breadcrumbs: [], faqs: [],
  };
  const extract = (snippet: string) => JSON.parse(snippet.split('\n').slice(1, -1).join('\n'));
  const article = extract(generateJsonLdSnippet(config));
  for (const field of ['author', 'publisher', 'mainEntityOfPage', 'image', 'datePublished', 'dateModified']) {
    assert.ok(!(field in article), field);
  }
  const product = { ...config, template: 'Product' as const };
  assert.ok(!('offers' in extract(generateJsonLdSnippet(product))));
  assert.deepEqual(extract(generateJsonLdSnippet({ ...product, productPrice: '0' })).offers,
    { '@type': 'Offer', price: '0', priceCurrency: 'JPY' });
  for (const template of ['BreadcrumbList', 'FAQPage', 'Organization'] as const) {
    assert.equal(generateJsonLdSnippet({ ...config, template }), '');
  }
  const meta = generateMetaTagsSnippet({ title: '資料案内', description: '', siteName: '',
    canonicalUrl: '', ogUrl: 'https://example.com/social', ogImageUrl: '', twitterCard: 'summary' });
  assert.doesNotMatch(meta, /canonical|og:image/);
  assert.match(meta, /og:url" content="https:\/\/example.com\/social"/);
});

test('optional asset errors, indexes and legacy snapshots keep their evidence', async () => {
  const sitemap = (rawText: string) => analyzeSitemapXml({ rawText, found: true, url: 'https://example.com/sitemap.xml', source: 'robots.txt', httpStatus: 200 });
  assert.equal(sitemap('<urlset><url><loc>https://example.com/').state, 'invalid');
  const index = sitemap('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://example.com/a.xml</loc></sitemap></sitemapindex>');
  assert.equal(index.urlEntryCount, 0);
  assert.equal(index.sitemapEntryCount, 1);
  const llms = analyzeLlmsTxt({ rawText: '# Guide\n- [本](../book)', found: true, httpStatus: 200, contentType: 'text/plain', fullTxtFound: false, url: 'https://example.com/docs/llms.txt' });
  assert.equal(llms.linkCount, 1);
  const before = { ...SAMPLE_REPORTS.healthy, llmsTxt: llms };
  const after = { ...before, llmsTxt: { ...llms, state: 'unknown' as const, found: false, httpStatus: 503 } };
  assert.equal(compareReports(before, after).llmsChange, null);
  assert.match(generateInspectionMarkdown(after), /取得不能・判定保留/);
  const legacy = { ...before, analysisVersion: undefined };
  assert.equal(buildPlainSummary(legacy).tone, 'info');
  assert.match(generateInspectionMarkdown(legacy), /以前の判定基準/);
  const shared = { ...before, robots: { ...before.robots, sourceText: '# FULL'.repeat(3000) } };
  const restored = await decodeReportSnapshot((await encodeReportSnapshot(shared)).token);
  assert.ok(restored);
  assert.equal(restored.robots.sourceText, undefined);
});

test('BOT_DETAILED_GUIDES covers all 13 bots with deep beginner guides, valid snippets, and working lookup helpers', () => {
  const merged = getAllMergedBotGuides();
  assert.equal(merged.length, 13);
  assert.equal(BOT_DETAILED_GUIDES.length, BOT_DEFINITIONS.length);

  const seenSlugs = new Set<string>();
  for (const { definition, guide } of merged) {
    assert.ok(guide.slug.length > 0 && !seenSlugs.has(guide.slug), `Duplicate or empty slug for ${definition.userAgent}`);
    seenSlugs.add(guide.slug);

    assert.ok(guide.oneLineSummary.length >= 15);
    assert.ok(guide.whatIsIt.length >= 40);
    assert.ok(guide.howItWorksPlain.length >= 30);
    assert.ok(guide.whatHappensIfAllowed.length >= 20);
    assert.ok(guide.whatHappensIfBlocked.length >= 20);
    assert.ok(guide.whatAiAndBotLooksFor.length >= 2);
    assert.ok(guide.vibeCodingPitfall.length >= 30);
    assert.ok(guide.recommendedBySiteType.length >= 2);
    assert.ok(guide.robotsAllowSnippet.includes(definition.userAgent));
    assert.ok(guide.robotsAllowSnippet.split('\n').every(line => line.trimStart().startsWith('#')));
    assert.ok(guide.robotsDisallowSnippet.includes(`User-agent: ${definition.userAgent}`));
    assert.ok(guide.officialDocUrl.startsWith('https://'));
    assert.ok(guide.relatedConfusions.length >= 1);

    for (const rel of guide.relatedConfusions) {
      assert.ok(
        getBotGuideBySlug(rel.targetSlug),
        `Invalid related bot slug "${rel.targetSlug}" on ${definition.userAgent}`
      );
    }

    // Lookup helpers work case-insensitively
    assert.equal(getBotGuideBySlug(guide.slug.toUpperCase())?.definition.userAgent, definition.userAgent);
    assert.equal(getBotGuideByUserAgent(definition.userAgent.toLowerCase())?.guide.slug, guide.slug);
    assert.equal(getBotGuideHref(definition.userAgent), `?bot=${guide.slug}`);
  }

  // Fact-checked official URLs & caveats
  assert.equal(
    getBotGuideBySlug('perplexitybot')?.guide.officialDocUrl,
    'https://docs.perplexity.ai/docs/resources/perplexity-crawlers'
  );
  assert.equal(
    getBotGuideBySlug('claudebot')?.guide.officialDocUrl,
    'https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler'
  );
  assert.ok(
    getBotGuideBySlug('perplexity-user')?.guide.howItWorksPlain.includes('無視'),
    'Perplexity-User must honestly state robots.txt non-compliance'
  );
  assert.ok(
    !getBotGuideBySlug('claudebot')?.guide.whatAiAndBotLooksFor.join('').includes('正確な大文字・小文字のトークン'),
    'ClaudeBot must not falsely claim User-agent is case-sensitive'
  );

  assert.equal(getBotGuideBySlug('non-existent-bot'), undefined);
  assert.equal(getBotGuideByUserAgent('UnknownBot'), undefined);
});

test('glossary definitions are complete and tokenizeTextWithGlossary safely highlights first occurrences without splitting URLs or partial words', () => {
  assert.ok(GLOSSARY_ENTRIES.length >= 20);
  const seenIds = new Set<string>();
  for (const entry of GLOSSARY_ENTRIES) {
    assert.ok(entry.id.length > 0 && !seenIds.has(entry.id), `Duplicate glossary ID: ${entry.id}`);
    seenIds.add(entry.id);
    assert.ok(entry.term.length > 0);
    assert.ok(entry.reading.length >= 4);
    assert.ok(entry.summary.length >= 20);
    assert.ok(entry.whyItMatters.length >= 15);
    assert.ok(entry.patterns.length >= 1);
    assert.equal(getGlossaryEntry(entry.id)?.term, entry.term);
  }

  // First-occurrence-only deduplication + multiple distinct terms
  const segs = tokenizeTextWithGlossary(
    'robots.txt と canonical を設定し、もう一度 robots.txt を確認してください。'
  );
  const termSegs = segs.filter((s) => s.type === 'term');
  assert.deepEqual(
    termSegs.map((s) => s.termId),
    ['robots-txt', 'canonical']
  );
  assert.equal(segs.map((s) => s.text).join(''), 'robots.txt と canonical を設定し、もう一度 robots.txt を確認してください。');

  // Must NOT match partial ASCII words (e.g., "span" must not trigger "SPA")
  const noPartial = tokenizeTextWithGlossary('<span>テスト</span>とworkspace');
  assert.equal(noPartial.filter((s) => s.type === 'term').length, 0);

  // Must NOT break URLs like https://example.com/robots.txt
  const urlSegs = tokenizeTextWithGlossary('https://example.com/robots.txt は未設置ですが robots.txt を作れます。');
  const urlTerms = urlSegs.filter((s) => s.type === 'term');
  assert.equal(urlTerms.length, 1);
  assert.equal(urlTerms[0].termId, 'robots-txt');
  assert.ok(urlSegs[0].text.includes('https://example.com/robots.txt'));

  // Key technical SEO & AI terms match accurately (including newly added beginner terms)
  const multiTerms = tokenizeTextWithGlossary(
    'JSON-LD・OGP・noindex・E-E-A-T・AI Overviews・SPA・SSR・WAF・llms.txt・クローラー・インデックス・テキスト比率・HTTPステータスコード・リダイレクト・lang属性'
  );
  const ids = new Set(multiTerms.filter((s) => s.type === 'term').map((s) => s.termId));
  for (const expected of [
    'json-ld',
    'ogp',
    'noindex',
    'eeat',
    'ai-overviews',
    'spa',
    'ssr',
    'waf',
    'llms-txt',
    'crawler',
    'index',
    'text-ratio',
    'http-status',
    'redirect',
    'html-lang',
  ]) {
    assert.ok(ids.has(expected), `Expected glossary term ${expected} to be tokenized`);
  }
  assert.equal(GLOSSARY_ENTRIES.length, 29);
  assert.ok(getGlossaryEntry('title-tag')?.whyItMatters.includes('10〜65文字'));
});

test('generateSpaFixPrompt generates tailored prompts for all 4 stacks and recommendGeneratorTab recommends spa when only SPA issue exists', () => {
  const spaOnlyReport = {
    ...SAMPLE_REPORTS.healthy,
    rawText: {
      ...SAMPLE_REPORTS.healthy.rawText,
      mainTextCharCount: 0,
      suspectedClientOnlySpa: true,
    },
  };
  const rec = recommendGeneratorTab(spaOnlyReport);
  assert.equal(rec.tab, 'spa');
  assert.ok(rec.reason.includes('SPA'));

  for (const framework of ['vite-react', 'nextjs', 'astro', 'static-cms'] as const) {
    const prompt = generateSpaFixPrompt({
      framework,
      targetUrl: 'https://demo.example.com/',
      pageTitle: 'デモページ',
      mainCharCount: 0,
    });
    assert.ok(prompt.includes('https://demo.example.com/'));
    assert.ok(prompt.includes('0文字'));
    assert.ok(prompt.includes('SSR') || prompt.includes('静的HTML') || prompt.includes('プリレンダ'));
  }
});

test('reportVisuals computes accurate 3-zone thresholds, Priority Top 3 actions, and severity-sorted Passed Audits split', () => {
  // Healthy report: 0 priority actions, all 3 thresholds pass, 0 issues & 10 passed checks
  const healthyActions = buildPriorityActions(SAMPLE_REPORTS.healthy);
  assert.equal(healthyActions.length, 0);

  const healthyThresholds = buildThresholdMetrics(SAMPLE_REPORTS.healthy);
  assert.equal(healthyThresholds.length, 3);
  for (const t of healthyThresholds) {
    assert.equal(t.status, 'pass', `Expected pass threshold for ${t.id}`);
    assert.ok(t.markerPct >= 0 && t.markerPct <= 100);
    const totalW = t.segments.reduce((acc, s) => acc + s.widthPct, 0);
    assert.ok(Math.abs(totalW - 100) < 0.2, `Segments must sum to 100% for ${t.id}`);
  }

  const healthySplit = splitAndSortSeoChecks(SAMPLE_REPORTS.healthy.seoChecks);
  assert.equal(healthySplit.issues.length, 0);
  assert.equal(healthySplit.passed.length, 10);

  // Blocked-SPA report: Top 3 high-impact actions (robots AI search block, SPA no-JS text, H1)
  const issueActions = buildPriorityActions(SAMPLE_REPORTS['blocked-spa']);
  assert.equal(issueActions.length, 3);
  assert.deepEqual(
    issueActions.map((a) => a.rank),
    [1, 2, 3]
  );
  assert.equal(issueActions[0].id, 'robots-ai-search');
  assert.equal(issueActions[0].generatorTab, 'robots');
  assert.equal(issueActions[1].id, 'seo-spa');
  assert.equal(issueActions[1].generatorTab, 'spa');
  assert.equal(issueActions[2].id, 'seo-h1');

  const issueThresholds = buildThresholdMetrics(SAMPLE_REPORTS['blocked-spa']);
  const titleT = issueThresholds.find((t) => t.id === 'title')!;
  const textT = issueThresholds.find((t) => t.id === 'main-text')!;
  assert.equal(titleT.status, 'warn');
  assert.ok(titleT.idealRangeLabel.includes('CrawlLensの編集目安'));
  assert.equal(textT.status, 'fail');
  assert.equal(textT.value, 0);

  const issueSplit = splitAndSortSeoChecks(SAMPLE_REPORTS['blocked-spa'].seoChecks);
  assert.equal(issueSplit.issues.length, 8);
  assert.equal(issueSplit.passed.length, 2);
  // Fail items must always sort ahead of warn items
  assert.equal(issueSplit.issues[0].status, 'fail');
  assert.equal(issueSplit.issues[1].status, 'warn');
  assert.equal(issueSplit.issues[2].status, 'warn');
});

test('reportShare builds clean PDF filenames, roundtrips compressed snapshot URLs, and rejects corrupted or unsafe tokens', async () => {
  // 1. Clean filesystem-safe PDF document title
  const pdfTitle = buildPdfDocumentTitle(SAMPLE_REPORTS['blocked-spa']);
  assert.ok(pdfTitle.startsWith('CrawlLens診断レポート_shop-demo.example.jp_'));
  assert.equal(pdfTitle.includes('/'), false);

  // 2. Roundtrip encode/decode on both sample reports
  for (const key of ['healthy', 'blocked-spa'] as const) {
    const sample = SAMPLE_REPORTS[key];
    const { token } = await encodeReportSnapshot(sample);
    assert.ok(token.startsWith('z.') || token.startsWith('j.'));

    const { url } = await buildSnapshotShareUrl('https://crawllens.app/?old=1#prev', sample);
    assert.ok(url.startsWith('https://crawllens.app/#share='));

    const extracted = extractShareTokenFromHash(`#share=${token}`);
    assert.equal(extracted, token);

    const decoded = await decodeReportSnapshot(`#share=${token}`);
    assert.ok(decoded, `Expected snapshot to decode for ${key}`);
    assert.equal(decoded!.finalUrl, sample.finalUrl);
    assert.equal(decoded!.seoChecks.length, sample.seoChecks.length);
    assert.equal(decoded!.robots.bots.length, sample.robots.bots.length);
    assert.equal(decoded!.seoSummary.criticalPass, sample.seoSummary.criticalPass);
  }

  // 3. Reject corrupted, missing, unknown prefix, and non-HTTP finalUrl tokens
  assert.equal(extractShareTokenFromHash('#other=123'), null);
  assert.equal(await decodeReportSnapshot(''), null);
  assert.equal(await decodeReportSnapshot('#share=z.not-valid-deflate-!!!'), null);
  assert.equal(await decodeReportSnapshot('#share=x.unknownprefix'), null);

  const evilReport = {
    ...SAMPLE_REPORTS.healthy,
    finalUrl: 'javascript:alert(1)',
  };
  const evilEncoded = await encodeReportSnapshot(evilReport);
  assert.equal(await decodeReportSnapshot(evilEncoded.token), null);

  // 4. Live re-inspect URL, summary text, and social/email links
  const liveUrl = buildLiveReinspectShareUrl('https://crawllens.app/#share=abc', 'https://example.com/a?b=1');
  assert.equal(liveUrl, 'https://crawllens.app/#url=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1');
  assert.equal(new URL(liveUrl).search, '');

  const summary = buildShareSummaryText(SAMPLE_REPORTS['blocked-spa'], liveUrl);
  assert.ok(summary.includes('【CrawlLens 技術診断結果】'));
  assert.ok(summary.includes('https://shop-demo.example.jp/products/desk'));
  assert.ok(summary.includes(liveUrl));

  const links = buildSocialShareLinks(SAMPLE_REPORTS['blocked-spa'], liveUrl);
  assert.ok(links.xUrl.startsWith('https://x.com/intent/tweet?'));
  assert.ok(links.lineUrl.startsWith('https://social-plugins.line.me/lineit/share?'));
  assert.ok(links.mailtoUrl.startsWith('mailto:?subject='));

  // 5. Markdown export parity: bot statuses, mainContentCharCount, and processing method.
  const blockedMd = generateInspectionMarkdown(SAMPLE_REPORTS['blocked-spa']);
  assert.ok(blockedMd.includes('初期HTMLメイン本文**: 0文字（ページ全体 32文字）'));
  assert.ok(blockedMd.includes('| 拒否 |'));
  assert.ok(blockedMd.includes('| 許可 |'));
  assert.ok(blockedMd.includes('[確認推奨]'));

  const manualWithUnspecifiedBot = {
    ...SAMPLE_REPORTS.healthy,
    isManual: true,
    robots: {
      ...SAMPLE_REPORTS.healthy.robots,
      bots: SAMPLE_REPORTS.healthy.robots.bots.map((b, i) =>
        i === 0 ? { ...b, status: 'unspecified' as const, matchedRule: null } : b
      ),
    },
  };
  const manualMd = generateInspectionMarkdown(manualWithUnspecifiedBot);
  assert.ok(manualMd.includes('貼り付けたコードをCrawlLensサーバーで解析'));
  assert.equal(manualMd.includes('HTTPステータス:'), false);
  assert.ok(manualMd.includes('| 許可（記載なし） |'));
});

test('traditional search restrictions reach the verdict, priorities, memo and exports', () => {
  for (const agents of [['Googlebot'], ['Bingbot'], ['Googlebot', 'Bingbot']]) {
    const robots = analyzeRobotsTxt({
      robotsUrl: 'https://example.com/robots.txt', found: true, httpStatus: 200, error: null,
      rawText: agents.map(agent => `User-agent: ${agent}`).join('\n') + '\nDisallow: /',
      targetPath: '/article',
    });
    const report = { ...SAMPLE_REPORTS.healthy, robots };
    assert.equal(robots.summary.searchAllowed, 2 - agents.length);
    assert.equal(robots.summary.aiSearchAllowed, 3);
    assert.equal(buildPlainSummary(report).tone, 'fail');
    assert.equal(buildPlainSummary({ ...report, htmlUnavailable: true }).tone, 'fail');
    assert.equal(buildPriorityActions(report)[0].id, 'robots-search');
    assert.equal(recommendGeneratorTab(report).tab, 'robots');
    for (const agent of agents) {
      assert.ok(buildPlainSummary(report).detail.includes(agent));
      assert.ok(generateHandoffMemo(report).includes(agent));
    }
    assert.match(generateInspectionMarkdown(report), /従来検索ボットの設定上の許可/);
    assert.match(buildShareSummaryText(report), /従来検索ボットの設定上の許可/);
  }
});

test('missing files permit crawling while unreadable or omitted rules remain unknown throughout reports', () => {
  for (const httpStatus of [404, 410, 403, 429, 500, 503, 200, null]) {
    const robots = analyzeRobotsTxt({
      robotsUrl: 'https://example.com/robots.txt', found: false, httpStatus,
      error: httpStatus === null ? 'timeout' : null, rawText: '', targetPath: '/',
    });
    const report = { ...SAMPLE_REPORTS.healthy, robots };
    if (httpStatus === 404 || httpStatus === 410) {
      assert.equal(robots.summary.searchAllowed, 2);
      assert.equal(robots.summary.aiSearchAllowed, 3);
      assert.equal(buildPlainSummary(report).tone, 'ok');
      continue;
    }
    assert.equal(robots.summary.searchAllowed, null);
    assert.equal(robots.summary.aiSearchAllowed, null);
    assert.equal(robots.summary.aiUserAllowed, null);
    assert.equal(robots.summary.aiTrainingBlocked, null);
    assert.equal(robots.summary.hasAccidentalAiSearchBlock, false);
    assert.ok(robots.bots.every(bot => bot.status === 'unknown' && bot.matchedRule === null));
    assert.equal(buildPlainSummary(report).tone, 'info');
    assert.match(buildPlainSummary(report).headline, /判定不能/);
    assert.match(buildPlainSummary({ ...report, isManual: true }).detail, /未入力/);
    assert.equal(buildPriorityActions(report)[0].id, 'robots-unknown');
    assert.match(generateInspectionMarkdown(report), /従来検索ボットの設定上の許可\*\*: 判定不能/);
    assert.match(buildShareSummaryText(report), /AI検索ボットの設定上の許可: 判定不能/);
    assert.match(generateHandoffMemo(report), /判定不能/);
    assert.equal(compareReports(SAMPLE_REPORTS['blocked-spa'], report).botChanges.length, 0);
    const legacy = { ...SAMPLE_REPORTS.healthy.robots, found: false, httpStatus };
    assert.deepEqual(summarizeRobotsAccess(legacy).summary, robots.summary);
  }
});



