import type {
  CheckSeverity,
  GeneratorTabId,
  InspectionReport,
  SeoCheckItem,
} from './types';
import { redirectCrawlIssue, robotsEvidenceNote } from './robotsParser.ts';

export type PriorityImpact = 'high' | 'medium';

export interface PriorityActionItem {
  id: string;
  rank: number;
  severity: 'fail' | 'warn';
  impact: PriorityImpact;
  impactLabel: string;
  title: string;
  summary: string;
  targetAnchor: string;
  generatorTab?: GeneratorTabId;
  actionLabel: string;
}

export interface ThresholdSegment {
  tone: 'red' | 'amber' | 'emerald';
  widthPct: number;
  label: string;
}

export interface ThresholdMetricModel {
  id: 'title' | 'description' | 'main-text';
  label: string;
  termId?: string;
  value: number;
  unit: string;
  status: CheckSeverity;
  markerPct: number;
  idealRangeLabel: string;
  distanceHint: string;
  segments: ThresholdSegment[];
  axisTicks: { pct: number; label: string }[];
}

function clampPct(value: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((value / max) * 1000) / 10));
}

/**
 * Computes PageSpeed Insights-style 3-zone threshold bar models for the 3 core numeric metrics
 * (title length, meta description length, and no-JS initial HTML main content length).
 */
export function buildThresholdMetrics(report: InspectionReport): ThresholdMetricModel[] {
  const titleLen = report.meta.title.length;
  const descLen = report.meta.description.length;
  const mainChars = report.rawText.mainContentCharCount ?? report.rawText.visibleCharCount;

  // 1. <title> length: 0 (fail) | 1..9 (warn) | 10..65 (pass, ideal 30..60) | 66..80+ (warn)
  const titleMax = 80;
  const titleStatus: CheckSeverity =
    titleLen === 0 ? 'fail' : titleLen >= 10 && titleLen <= 65 ? 'pass' : 'warn';
  const titleDistanceHint = titleLen ? '検索結果での表示幅は端末や文字によって変わります。' : 'このページの主題を表すタイトルを設定してください。';

  const titleMetric: ThresholdMetricModel = {
    id: 'title',
    label: 'title文字数',
    termId: 'title-tag',
    value: titleLen,
    unit: '文字',
    status: titleStatus,
    markerPct: clampPct(titleLen, titleMax),
    idealRangeLabel: 'CrawlLensの編集目安 10〜65文字',
    distanceHint: titleDistanceHint,
    segments: [
      { tone: 'red', widthPct: 2.5, label: '未設定' },
      { tone: 'amber', widthPct: 10, label: '短め（1〜9）' },
      { tone: 'emerald', widthPct: 68.75, label: '適正（10〜65）' },
      { tone: 'amber', widthPct: 18.75, label: '長め（66〜）' },
    ],
    axisTicks: [
      { pct: 0, label: '0' },
      { pct: 12.5, label: '10' },
      { pct: 81.25, label: '65' },
      { pct: 100, label: '80+' },
    ],
  };

  // 2. meta description length: 0 (warn) | 1..49 (warn) | 50..170 (pass, ideal 60..160) | 171..240+ (warn)
  const descMax = 240;
  const descStatus: CheckSeverity =
    descLen >= 50 && descLen <= 170 ? 'pass' : 'warn';
  const descDistanceHint = descLen ? 'Googleは検索語に応じて本文から抜粋することもあります。' : 'このページの要点を示す説明文があるか確認してください。';

  const descMetric: ThresholdMetricModel = {
    id: 'description',
    label: '紹介文（desc）文字数',
    termId: 'meta-description',
    value: descLen,
    unit: '文字',
    status: descStatus,
    markerPct: clampPct(descLen, descMax),
    idealRangeLabel: 'CrawlLensの編集目安 50〜170文字',
    distanceHint: descDistanceHint,
    segments: [
      { tone: 'amber', widthPct: 20.8, label: '短め・未設定（0〜49）' },
      { tone: 'emerald', widthPct: 50, label: '適正（50〜170）' },
      { tone: 'amber', widthPct: 29.2, label: '長め（171〜）' },
    ],
    axisTicks: [
      { pct: 0, label: '0' },
      { pct: 20.8, label: '50' },
      { pct: 70.8, label: '170' },
      { pct: 100, label: '240+' },
    ],
  };

  // 3. Initial HTML main text length: 0..39 or suspected SPA (fail) | 40..119 (warn) | 120..300+ (pass)
  const textMax = 300;
  const textStatus = report.seoChecks.find(check => check.id === 'no-js-text')?.status ?? 'info';
  const textDistanceHint = '重要な説明が初期HTMLに含まれるか、実際の表示と照合してください。';

  const textMetric: ThresholdMetricModel = {
    id: 'main-text',
    label: '初期HTML本文（JSなし）',
    termId: 'ssr',
    value: mainChars,
    unit: '文字',
    status: textStatus,
    markerPct: clampPct(mainChars, textMax),
    idealRangeLabel: 'CrawlLensの本文量の目安 120文字〜',
    distanceHint: textDistanceHint,
    segments: [
      { tone: 'amber', widthPct: 13.3, label: '少なめ（0〜39）' },
      { tone: 'amber', widthPct: 26.7, label: '少なめ（40〜119）' },
      { tone: 'emerald', widthPct: 60, label: '十分（120〜）' },
    ],
    axisTicks: [
      { pct: 0, label: '0' },
      { pct: 13.3, label: '40' },
      { pct: 40, label: '120' },
      { pct: 100, label: '300+' },
    ],
  };

  return [titleMetric, descMetric, textMetric];
}

/**
 * Splits SEO checks into actionable issues (sorted by severity then priority) and passed checks,
 * mirroring Lighthouse's "Diagnostics / Issues" + collapsed "Passed Audits" presentation.
 */
export function splitAndSortSeoChecks(checks: SeoCheckItem[]): {
  issues: SeoCheckItem[];
  passed: SeoCheckItem[];
} {
  const severityWeight = (s: CheckSeverity): number =>
    s === 'fail' ? 0 : s === 'warn' ? 1 : 2;
  const priorityWeight = (p: SeoCheckItem['priority']): number =>
    p === 'critical' ? 0 : 1;

  const issues = checks
    .filter((c) => c.status === 'fail' || c.status === 'warn')
    .sort((a, b) => {
      const sDiff = severityWeight(a.status) - severityWeight(b.status);
      if (sDiff !== 0) return sDiff;
      return priorityWeight(a.priority) - priorityWeight(b.priority);
    });

  const passed = checks.filter((c) => c.status === 'pass' || c.status === 'info');

  return { issues, passed };
}

/**
 * Selects up to 3 highest-impact concrete actions across robots.txt, SPA rendering, and SEO HTML checks.
 */
export function buildPriorityActions(report: InspectionReport): PriorityActionItem[] {
  const candidates: (Omit<PriorityActionItem, 'rank'> & { score: number })[] = [];
  const htmlUnavailable = Boolean(report.htmlUnavailable || report.wafBlocked);
  const findCheck = (id: string) => report.seoChecks.find((c) => c.id === id);

  const route = redirectCrawlIssue(report.redirectChain);
  if (route) candidates.push({ id: 'robots-redirect', score: 101, severity: route.blocked ? 'fail' : 'warn', impact: 'high',
    impactLabel: '経路を確認', title: route.headline, summary: route.detail, targetAnchor: '#section-robots', actionLabel: '転送経路を見る' });
  if (report.robots.summary.searchAllowed === null) {
    candidates.push({
      id: 'robots-unknown',
      score: 94,
      severity: 'warn',
      impact: 'medium',
      impactLabel: '要確認',
      title: report.isManual ? 'robots.txt を入力して巡回設定を確認する' : 'robots.txt の応答を確認して再診断する',
      summary: robotsEvidenceNote(report.robots, report.isManual),
      targetAnchor: '#section-robots',
      actionLabel: '判定の詳細を見る',
    });
  }

  if (report.sitemap.state === 'invalid') {
    candidates.push({
      id: 'sitemap-format', score: 72, severity: 'warn', impact: 'medium', impactLabel: '確認推奨',
      title: 'サイトマップの形式を確認する', summary: report.sitemap.url + ' のXML形式と名前空間を確認してください。',
      targetAnchor: '#section-seo', actionLabel: 'サイトマップの診断を見る',
    });
  }

  // 1. Accidental AI search bot block in robots.txt (always checked even when HTML unavailable)
  if (report.robots.summary.hasAccidentalAiSearchBlock) {
    const blockedNames = report.robots.bots
      .filter((b) => b.role === 'ai-search' && b.status === 'blocked')
      .map((b) => b.name);
    candidates.push({
      id: 'robots-ai-search',
      score: 96,
      severity: 'fail',
      impact: 'high',
      impactLabel: '影響度：高',
      title: `AI検索・引用ボット${blockedNames.length}種の拒否設定を見直す`,
      summary: `${blockedNames.join('・')}が robots.txt でブロックされています。AI検索への出典掲載を望むなら許可設定へ変更してください。`,
      targetAnchor: '#section-robots',
      generatorTab: 'robots',
      actionLabel: 'robots.txt を生成',
    });
  }

  // Traditional search bot blocked
  const blockedSearchBots = report.robots.bots.filter(
    (b) => b.role === 'search' && b.status === 'blocked'
  );
  if (blockedSearchBots.length > 0) {
    candidates.push({
      id: 'robots-search',
      score: 100,
      severity: 'fail',
      impact: 'high',
      impactLabel: '影響度：高',
      title: `${blockedSearchBots.map((b) => b.userAgent).join('・')} の巡回制限を確認する`,
      summary: 'このページを巡回させたい場合は、該当するルールを見直してください。巡回を拒否していても、外部リンクなどを通じてURLが検索結果に載る場合があります。',
      targetAnchor: '#section-robots',
      generatorTab: 'robots',
      actionLabel: 'robots.txt を修正',
    });
  }

  if (!htmlUnavailable) {
    const indexCheck = findCheck('indexability');
    if (indexCheck?.status === 'fail' || indexCheck?.status === 'warn') {
      candidates.push({
        id: 'seo-indexability',
        score: 99,
        severity: indexCheck.status,
        impact: 'high',
        impactLabel: '影響度：高',
        title: '検索への掲載方針と対象の指示を確認する',
        summary: indexCheck.observed + '。' + indexCheck.guidance,
        targetAnchor: '#section-seo',
        actionLabel: '該当項目を見る',
      });
    }

    const noJsCheck = findCheck('no-js-text');
    const mainChars = report.rawText.mainContentCharCount ?? report.rawText.visibleCharCount;
    if (noJsCheck?.status === 'fail' || report.rawText.suspectedClientOnlySpa) {
      candidates.push({
        id: 'seo-spa',
        score: 95,
        severity: 'fail',
        impact: 'high',
        impactLabel: '影響度：高',
        title: `初期HTMLと画面の本文を照合する（現在 ${mainChars.toLocaleString('ja-JP')}文字）`,
        summary: 'ブラウザで表示される本文と比較し、必要な情報が初期HTMLに欠けている場合に配信方法を検討してください。',
        targetAnchor: '#section-raw-text',
        generatorTab: 'spa',
        actionLabel: 'SPA対策プロンプトを開く',
      });
    }

    const httpsCheck = findCheck('https');
    if (httpsCheck?.status === 'warn' || httpsCheck?.status === 'fail') {
      candidates.push({
        id: 'seo-https',
        score: 92,
        severity: httpsCheck.status,
        impact: 'high',
        impactLabel: '影響度：高',
        title: 'HTTPSでの配信設定を確認する',
        summary: httpsCheck.guidance,
        targetAnchor: '#section-seo',
        actionLabel: '該当項目を見る',
      });
    }

    const h1Check = findCheck('h1');
    if (h1Check?.status === 'fail' || h1Check?.status === 'warn') {
      candidates.push({
        id: 'seo-h1',
        score: 80,
        severity: h1Check.status,
        impact: 'high',
        impactLabel: '影響度：高',
        title: 'ページの主題を示す見出しを確認する',
        summary: h1Check.guidance,
        targetAnchor: '#section-seo',
        actionLabel: '該当項目を見る',
      });
    }

    const titleCheck = findCheck('title');
    if (titleCheck && (titleCheck.status === 'fail' || titleCheck.status === 'warn')) {
      candidates.push({
        id: 'seo-title',
        score: titleCheck.status === 'fail' ? 90 : 76,
        severity: titleCheck.status,
        impact: titleCheck.status === 'fail' ? 'high' : 'medium',
        impactLabel: titleCheck.status === 'fail' ? '影響度：高' : '影響度：中',
        title:
          titleCheck.status === 'fail'
            ? 'ページ固有の <title> タグを設定する'
            : `タイトルがページの内容を表しているか確認する（現在 ${report.meta.title.length}文字）`,
        summary: titleCheck.guidance,
        targetAnchor: '#section-seo',
        generatorTab: 'meta',
        actionLabel: 'メタタグを作成',
      });
    }

    const canonicalCheck = findCheck('canonical');
    if (canonicalCheck?.status === 'warn' || canonicalCheck?.status === 'fail') {
      candidates.push({
        id: 'seo-canonical',
        score: canonicalCheck.status === 'fail' ? 98 : 70,
        severity: canonicalCheck.status,
        impact: 'medium',
        impactLabel: '影響度：中',
        title: '指定した正規URLが意図どおりか確認する',
        summary: canonicalCheck.guidance,
        targetAnchor: '#section-seo',
        generatorTab: 'meta',
        actionLabel: 'メタタグを作成',
      });
    }

    const descCheck = findCheck('description');
    if (descCheck?.status === 'warn') {
      candidates.push({
        id: 'seo-description',
        score: 64,
        severity: 'warn',
        impact: 'medium',
        impactLabel: '影響度：中',
        title: '検索者に伝えたいページの要約を確認する',
        summary: descCheck.guidance,
        targetAnchor: '#section-seo',
        generatorTab: 'meta',
        actionLabel: 'メタタグを作成',
      });
    }

    const ogpCheck = findCheck('ogp');
    if (ogpCheck?.status === 'warn') {
      candidates.push({
        id: 'seo-ogp',
        score: 58,
        severity: 'warn',
        impact: 'medium',
        impactLabel: '影響度：中',
        title: 'SNS共有用の OGP タグ（og:image 等）を揃える',
        summary: ogpCheck.guidance,
        targetAnchor: '#section-preview',
        generatorTab: 'meta',
        actionLabel: 'OGPタグを作成',
      });
    }

    const ldCheck = findCheck('structured-data');
    if (ldCheck && (ldCheck.status === 'fail' || ldCheck.status === 'warn')) {
      candidates.push({
        id: 'seo-jsonld',
        score: ldCheck.status === 'fail' ? 72 : 52,
        severity: ldCheck.status,
        impact: 'medium',
        impactLabel: '影響度：中',
        title:
          ldCheck.status === 'fail'
            ? 'JSON-LD の構文エラーを修正する'
            : '構造化データの形式と型を確認する',
        summary: ldCheck.guidance,
        targetAnchor: '#section-structured',
        generatorTab: 'jsonld',
        actionLabel: 'JSON-LDを作成',
      });
    }

    if (noJsCheck?.status === 'warn' && !report.rawText.suspectedClientOnlySpa) {
      candidates.push({
        id: 'seo-low-text',
        score: 68,
        severity: 'warn',
        impact: 'medium',
        impactLabel: '影響度：中',
        title: `初期HTMLに必要な本文があるか確認する（現在 ${mainChars}文字）`,
        summary: '重要な説明が画像内テキストや遅延読み込みになっていないか確認しましょう。',
        targetAnchor: '#section-raw-text',
        actionLabel: '本文イメージを見る',
      });
    }
  }

  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ score: _score, ...item }, idx) => ({
      ...item,
      rank: idx + 1,
    }));
}
