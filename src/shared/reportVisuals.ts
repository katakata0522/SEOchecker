import type {
  CheckSeverity,
  GeneratorTabId,
  InspectionReport,
  SeoCheckItem,
} from './types';
import { robotsEvidenceNote } from './robotsParser.ts';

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
  const titleDistanceHint =
    titleLen === 0
      ? '未設定です。まずは30〜60文字のタイトルを入れましょう'
      : titleLen < 10
        ? `あと${10 - titleLen}文字で合格（目安 30〜60文字）`
        : titleLen <= 60
          ? titleLen >= 30
            ? '緑ゾーン内（検索結果で省略されにくい理想的な長さ）'
            : '合格範囲内（30〜60文字にすると主題がさらに明確）'
          : titleLen <= 65
            ? '合格範囲内（スマホでは後半が少し省略されることがあります）'
            : `上限目安を${titleLen - 65}文字超過（65文字以下に調整推奨）`;

  const titleMetric: ThresholdMetricModel = {
    id: 'title',
    label: 'title文字数',
    termId: 'title-tag',
    value: titleLen,
    unit: '文字',
    status: titleStatus,
    markerPct: clampPct(titleLen, titleMax),
    idealRangeLabel: '合格 10〜65文字（推奨 30〜60）',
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
  const descDistanceHint =
    descLen === 0
      ? '未設定です。60〜160文字で要約を入れると親切です'
      : descLen < 50
        ? `あと${50 - descLen}文字で緑ゾーン（目安 60〜160文字）`
        : descLen <= 170
          ? '緑ゾーン内（検索結果で読みやすい長さです）'
          : `上限目安を${descLen - 170}文字超過（160文字前後に整理推奨）`;

  const descMetric: ThresholdMetricModel = {
    id: 'description',
    label: '紹介文（desc）文字数',
    termId: 'meta-description',
    value: descLen,
    unit: '文字',
    status: descStatus,
    markerPct: clampPct(descLen, descMax),
    idealRangeLabel: '合格 50〜170文字（推奨 60〜160）',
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
  const textStatus: CheckSeverity = report.rawText.suspectedClientOnlySpa
    ? 'fail'
    : mainChars >= 120
      ? 'pass'
      : 'warn';
  const textDistanceHint = report.rawText.suspectedClientOnlySpa
    ? `現在${mainChars.toLocaleString('ja-JP')}文字。あと${Math.max(1, 120 - mainChars)}文字以上を初期HTMLに出すと緑ゾーンです`
    : mainChars < 120
      ? `あと${120 - mainChars}文字で緑ゾーン（目安 120文字〜）`
      : '緑ゾーン内（JSなしのAIボットでも本文を読み取れます）';

  const textMetric: ThresholdMetricModel = {
    id: 'main-text',
    label: '初期HTML本文（JSなし）',
    termId: 'ssr',
    value: mainChars,
    unit: '文字',
    status: textStatus,
    markerPct: clampPct(mainChars, textMax),
    idealRangeLabel: '合格 120文字〜',
    distanceHint: textDistanceHint,
    segments: [
      { tone: 'red', widthPct: 13.3, label: 'SPA白紙リスク（0〜39）' },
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
    if (indexCheck?.status === 'fail') {
      candidates.push({
        id: 'seo-indexability',
        score: 99,
        severity: 'fail',
        impact: 'high',
        impactLabel: '影響度：高',
        title: 'noindex 設定を解除して検索登録を許可する',
        summary: '公開ページに noindex が入っていると、Google検索にもAI検索にも掲載されません。',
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
        title: `JSなし初期HTMLに本文を出力する（現在 ${mainChars.toLocaleString('ja-JP')}文字）`,
        summary: 'JavaScriptを実行しないAI検索ボットから本文が白紙に見えています。SSRまたは事前HTML生成への切替が最も効果的です。',
        targetAnchor: '#section-raw-text',
        generatorTab: 'spa',
        actionLabel: 'SPA対策プロンプトを開く',
      });
    }

    const httpsCheck = findCheck('https');
    if (httpsCheck?.status === 'fail') {
      candidates.push({
        id: 'seo-https',
        score: 92,
        severity: 'fail',
        impact: 'high',
        impactLabel: '影響度：高',
        title: '常時HTTPS（SSL暗号化）へリダイレクトする',
        summary: 'http:// のままだとブラウザ警告が出て信頼性・検索評価の両面で不利になります。',
        targetAnchor: '#section-seo',
        actionLabel: '該当項目を見る',
      });
    }

    const h1Check = findCheck('h1');
    if (h1Check?.status === 'fail') {
      candidates.push({
        id: 'seo-h1',
        score: 88,
        severity: 'fail',
        impact: 'high',
        impactLabel: '影響度：高',
        title: 'ページの主題を示す H1 見出しを1つ設置する',
        summary: '初期HTML内に <h1> が見つかりませんでした。主題となる見出しを1つ配置すると検索・AIの理解が大きく安定します。',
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
            : `titleタグの長さを30〜60文字に整える（現在 ${report.meta.title.length}文字）`,
        summary:
          titleCheck.status === 'fail'
            ? '検索結果の見出しが空になりクリック率が大きく落ちます。'
            : 'ページ内容が具体的に伝わる長さへ整えると、検索結果とAI引用のタイトルが正確になります。',
        targetAnchor: '#section-seo',
        generatorTab: 'meta',
        actionLabel: 'メタタグを作成',
      });
    }

    const canonicalCheck = findCheck('canonical');
    if (canonicalCheck?.status === 'warn') {
      candidates.push({
        id: 'seo-canonical',
        score: 70,
        severity: 'warn',
        impact: 'medium',
        impactLabel: '影響度：中',
        title: 'canonical（正規URL）を絶対URLで宣言する',
        summary: 'URLパラメータ違いによる重複評価を防ぎ、代表ページを検索エンジンへ明確に伝えます。',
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
        title: 'meta description（60〜160文字の要約）を整える',
        summary: '検索結果の抜粋文が分かりやすくなり、ページ内容の要点を正しく伝えられます。',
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
        summary: 'X・LINE・Slackでシェアされた際に画像付きカードで見やすく表示されます。',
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
            : '構造化データ（JSON-LD）を追加する',
        summary: '著者・運営元・FAQなどを機械が正確に解釈できるようになります。',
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
        title: `初期HTMLのメイン本文を増やす（現在 ${mainChars}文字）`,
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
