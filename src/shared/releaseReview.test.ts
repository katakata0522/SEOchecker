import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SearchSocialPreview } from '../components/SearchSocialPreview.tsx';
import { getBotGuideByUserAgent } from './botGuides.ts';
import { SAMPLE_REPORTS, buildPlainSummary } from './generators.ts';
import { analyzeHtmlDocument, analyzeSitemapXml } from './htmlAnalyzer.ts';
import { decodeReportSnapshot, encodeReportSnapshot } from './reportShare.ts';
import { BOT_DEFINITIONS, evaluateBotAgainstRobots, generateRobotsTxt, parseRobotsTxt, redirectCrawlIssue } from './robotsParser.ts';

const url = 'https://example.com/catalog';
function analyze(head: string, xRobotsTag: string[] = [], linkHeaders: string[] = [], body = '') {
  return analyzeHtmlDocument({ html: '<html><head>' + head + '</head><body>' + body + '</body></html>', finalUrl: url, xRobotsTag, linkHeaders });
}
function allowed(raw: string, pathname: string, agent = 'Googlebot') {
  const bot = BOT_DEFINITIONS.find(b => b.userAgent === agent)!;
  return evaluateBotAgainstRobots(parseRobotsTxt(raw), bot, pathname).status;
}

test('guide allow example preserves wildcard exclusions and their longer allow exceptions', () => {
  const source = 'User-agent: *\nDisallow: /archive/\nAllow: /archive/catalog/open';
  for (const bot of BOT_DEFINITIONS) {
    const snippet = getBotGuideByUserAgent(bot.userAgent)!.guide.robotsAllowSnippet;
    assert.equal(allowed(source + '\n\n' + snippet, '/archive/catalog', bot.userAgent), 'blocked');
    assert.equal(allowed(source + '\n\n' + snippet, '/archive/catalog/open', bot.userAgent), 'allowed');
  }
});

test('denying Googlebot updates equivalent versioned groups and keeps other members of a group', () => {
  const existingText = 'User-agent: Googlebot/1.2\nUser-agent: Bingbot\nAllow: /\n\nUser-agent: Googlebot\nAllow: /catalog';
  const output = generateRobotsTxt({ preset: 'custom', existingText, botPolicies: { Googlebot: 'disallow' }, disallowPaths: [], sitemapUrl: '' });
  assert.equal(allowed(output, '/catalog'), 'blocked');
  assert.equal(allowed(output, '/catalog', 'Bingbot'), 'allowed');
});

test('expired, upcoming, invalid and narrowly scoped publication dates have distinct, dated evidence', () => {
  for (const [value, status, evidence] of [
    ['2020-09-21', 'fail', '過ぎています'], ['Fri, 25 Jun 2010 15:00:00 GMT', 'fail', '過ぎています'],
    ['2099-09-21', 'warn', '設定されています'], ['2023-02-30', 'warn', '解釈できません'],
    ['31 Feb 2023 12:00:00 GMT', 'warn', '解釈できません'], ['someday', 'warn', '解釈できません'],
  ]) {
    const report = analyze('', ['unavailable_after: ' + value]);
    const item = report.seoChecks.find(c => c.id === 'indexability')!;
    assert.equal(item.status, status, value);
    assert.ok(item.guidance.includes(evidence));
    if (status === 'fail') assert.match(buildPlainSummary({ ...SAMPLE_REPORTS.healthy, seoChecks: [item] }).headline, /掲載期限/);
  }
  assert.equal(analyze('', ['googlebot-news: unavailable_after: 2020-09-21']).seoChecks.find(c => c.id === 'indexability')?.status, 'warn');
});

test('unused body canonicals, contradictory declarations, HTTP-only canonicals and HTML bases', () => {
  const html = '<link rel="canonical" href="' + url + '">';
  const field = '<' + url + '>; title="a,b;c"; rel="canonical"';
  for (const [head, fields, body, expected] of [
    ['', [field], '', 'pass'], [html, [field], '', 'pass'], [html, ['</other>; rel=canonical'], '', 'fail'],
    [html + '<link rel="canonical" href="/other">', [], '', 'fail'], ['', [], html, 'warn'],
    ['<base href="https://example.com/sub/"><link rel="canonical" href="page">', [], '', 'warn'],
  ] as const) {
    const result = analyze(head, [], [...fields], body);
    assert.equal(result.seoChecks.find(c => c.id === 'canonical')?.status, expected);
    if (expected === 'fail') assert.equal(result.meta.canonical, null);
  }
});

test('header scopes reset on each field, and SVG titles never supply document titles', () => {
  const result = analyze('', ['googlebot: nofollow', 'noindex'], [], '<svg><title>古典資料目録のロゴマーク</title></svg>');
  const item = result.seoChecks.find(c => c.id === 'indexability')!;
  assert.equal(item.status, 'fail');
  assert.match(item.observed, /googlebot: nofollow \/ robots: noindex/);
  assert.equal(result.meta.title, '');
});

test('robots on earlier redirect hops and the sitemap namespace affect their respective findings', () => {
  const chain = [{ url: 'https://example.com/old-catalog', status: 301, blockedSearchBots: ['Googlebot'] }, { url, status: 200, blockedSearchBots: [] }];
  assert.equal(redirectCrawlIssue(chain)?.blocked, true);
  assert.equal(buildPlainSummary({ ...SAMPLE_REPORTS.healthy, redirectChain: chain }).tone, 'fail');
  const xml = (ns: string) => analyzeSitemapXml({ url, httpStatus: 200, found: true, source: 'default-path',
    rawText: '<urlset' + ns + '><url><loc>' + url + '</loc></url></urlset>' }).state;
  assert.equal(xml(''), 'invalid');
  assert.equal(xml(' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'), 'found');
  const report = structuredClone(SAMPLE_REPORTS.healthy);
  report.sitemap.state = 'invalid';
  assert.match(buildPlainSummary(report).headline, /サイトマップの形式/);
});

test('sharing omits embedded image bytes, preserves SEO evidence, and enforces the receiver limit at creation', async () => {
  const report = structuredClone(SAMPLE_REPORTS.healthy);
  report.meta.ogImage = 'data:image/png;base64,' + randomBytes(103008).toString('base64');
  const { token } = await encodeReportSnapshot(report);
  const shared = await decodeReportSnapshot(token);
  assert.ok(shared?.sharedImageOmitted);
  assert.equal(shared.meta.ogImage, null);
  assert.deepEqual(shared.seoChecks, report.seoChecks);
  report.seoChecks[0].observed = randomBytes(50000).toString('base64');
  await assert.rejects(encodeReportSnapshot(report), /PDFまたはMarkdown/);
});

test('SNS preview waits for a reader action before contacting the image host', async () => {
  const report = structuredClone(SAMPLE_REPORTS.healthy);
  report.isDemo = false;
  report.isManual = false;
  report.meta.ogImage = 'https://images.catalogue.org/cover.jpg';
  const { token } = await encodeReportSnapshot(report);
  const snapshot = await decodeReportSnapshot(token);
  assert.ok(snapshot);
  for (const input of [report, snapshot, { ...report, isManual: true }]) {
    const html = renderToStaticMarkup(createElement(SearchSocialPreview, { report: input }));
    assert.doesNotMatch(html, /<img\b|as="image"/);
    assert.match(html, /配信元から画像を読み込む/);
  }
});
