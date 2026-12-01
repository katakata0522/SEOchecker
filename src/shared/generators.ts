import { ANALYSIS_VERSION, historicalNote, isCurrentReport, reportTargetLabel } from './reportVersion.ts';
import { assetState, llmsLabel, sitemapLabel } from './assetStatus.ts';
import type {
  CheckSeverity,
  GeneratorTabId,
  InspectionReport,
  JsonLdGeneratorConfig,
  LlmsGeneratorConfig,
  MetaTagGeneratorConfig,
  PlainSummary,
  ReportBotDiff,
  ReportDiff,
  ReportSeoDiff,
} from './types.ts';
import { botPolicyNote, formatBotCount, getBlockedSearchBots, redirectCrawlIssue, robotsEvidenceNote } from './robotsParser.ts';

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for sandboxed iframe environments
  }
  try {
    if (typeof document === 'undefined') return false;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function downloadTextFile(
  filename: string,
  content: string,
  mime = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildPlainSummary(report: InspectionReport): PlainSummary {
  if (!isCurrentReport(report)) return { tone: 'info', headline: '以前の判定基準で保存した診断', detail: historicalNote };
  const htmlUnavailable = report.htmlUnavailable || report.wafBlocked;
  const checks = htmlUnavailable ? [] : report.seoChecks;
  const criticalFails = checks.filter(
    (c) => c.priority === 'critical' && c.status === 'fail'
  );
  const criticalWarns = checks.filter(
    (c) => c.priority === 'critical' && c.status === 'warn'
  );
  const recommendedHints = checks.filter(
    (c) => c.priority === 'recommended' && (c.status === 'warn' || c.status === 'fail')
  );
  const blockedSearch = getBlockedSearchBots(report.robots);
  const route = redirectCrawlIssue(report.redirectChain);
  const notes: string[] = route ? [route.detail] : [];
  const sitemapInvalid = assetState(report.sitemap, report.isManual) === 'invalid';
  const canonicalConflict = recommendedHints.find(c => c.id === 'canonical' && c.status === 'fail');
  if (report.robots.summary.searchAllowed === null) {
    notes.push(robotsEvidenceNote(report.robots, report.isManual));
  }
  if (htmlUnavailable) {
    notes.push(report.htmlUnavailableReason || report.wafNotice || 'HTMLは未計測です。');
  }

  if (criticalFails.length > 0 || blockedSearch.length > 0 || route?.blocked) {
    const shortSeoLabel = (id: string, fallback: string): string => {
      switch (id) {
        case 'https':
          return 'HTTPS対応';
        case 'indexability':
          return '検索登録・掲載の制限';
        case 'title':
          return 'ページタイトル';
        case 'h1':
          return 'H1見出し';
        case 'no-js-text':
          return 'JSなしでの本文読取';
        default:
          return fallback;
      }
    };
    const reasons: string[] = [];
    if (criticalFails.length > 0 || criticalWarns.length > 0) {
      const parts: string[] = [];
      if (criticalFails.length > 0) {
        parts.push(
          `要対応 ${criticalFails.length}件（${criticalFails
            .map((c) => shortSeoLabel(c.id, c.label))
            .slice(0, 2)
            .join('・')}）`
        );
      }
      if (criticalWarns.length > 0) {
        parts.push(
          `確認推奨 ${criticalWarns.length}件（${criticalWarns
            .map((c) => shortSeoLabel(c.id, c.label))
            .slice(0, 2)
            .join('・')}）`
        );
      }
      reasons.push(`基本チェックで${parts.join('・')}`);
    }
    if (blockedSearch.length > 0) {
      reasons.unshift(`${blockedSearch.map((b) => b.userAgent).join('・')} の巡回が、このURLで拒否されています`);
    }
    let headline = 'SEOの基本項目に要対応の箇所があります';
    if (criticalFails.some(c => c.expiredForGoogle)) headline = 'Googleの検索結果への掲載期限が過ぎています';
    else if (route?.blocked) headline = route.headline;
    else if (blockedSearch.length) headline = '検索ボットの巡回を制限する設定があります';
    return {
      tone: 'fail',
      headline,
      detail: [...reasons, ...notes].join('。 '),
    };
  }

  if (canonicalConflict) {
    return { tone: 'fail', headline: '正規URLの指定が競合しています', detail: [canonicalConflict.observed, ...notes].join('。') };
  }
  if (notes.length > 0) {
    const hintCount = criticalWarns.length + recommendedHints.length;
    if (hintCount) notes.push(`HTMLの確認項目は${hintCount}件です。`);
    return {
      tone: hintCount || route ? 'warn' : 'info',
      headline: route ? route.headline : report.robots.summary.searchAllowed === null ? '検索ボットの巡回可否は判定不能です' : 'HTMLは未計測です',
      detail: notes.join(' '),
    };
  }

  if (sitemapInvalid) {
    return { tone: 'warn', headline: 'サイトマップの形式を確認してください',
      detail: report.sitemap.url + ' から取得した内容をサイトマップとして読み取れませんでした。' };
  }
  if (criticalWarns.length > 0 || recommendedHints.length > 0) {
    const hintParts: string[] = [];
    if (criticalWarns.length > 0) hintParts.push(`基本項目で確認推奨 ${criticalWarns.length}件`);
    if (recommendedHints.length > 0) hintParts.push(`補助 ${recommendedHints.length}件`);
    return {
      tone: 'warn',
      headline: 'robots.txt に検索巡回の拒否はありません。HTMLに確認項目があります',
      detail: `${hintParts.join('・')}。各項目の設定値と判定理由を確認できます。`,
    };
  }

  return {
    tone: 'ok',
    headline: '確認できた設定に要対応の項目はありません',
    detail: 'このURLの検索巡回を拒否する設定は見つかりませんでした。HTMLの集計から未計測・参考情報は除いています。',
  };
}

export function recommendGeneratorTab(report: InspectionReport): {
  tab: GeneratorTabId;
  reason: string;
} {
  const searchBlocked = getBlockedSearchBots(report.robots).length > 0;
  if (searchBlocked || (!report.robots.found && report.robots.summary.searchAllowed !== null)) {
    return {
      tab: 'robots',
      reason: searchBlocked
        ? '検索ボットへの巡回制限が見つかったため、robots.txt の設定を表示しています。'
        : 'robots.txt が未設置のため、robots.txt 作成タブを開きました。',
    };
  }
  const htmlUnavailable = Boolean(report.htmlUnavailable || report.wafBlocked);
  if (!htmlUnavailable) {
    if (report.rawText.suspectedClientOnlySpa) {
      return {
        tab: 'spa',
        reason:
          'JavaScriptなしでの初期HTML本文が極端に少ないため、SPA / SSR対策（AIツール向け修正プロンプト）タブを開きました。',
      };
    }
    const metaIds = new Set(['title', 'description', 'canonical', 'ogp']);
    const hasMetaIssue = report.seoChecks.some(
      (c) => metaIds.has(c.id) && (c.status === 'fail' || c.status === 'warn')
    );
    if (hasMetaIssue) {
      return {
        tab: 'meta',
        reason:
          'title・description・canonical・OGP に見直し項目があるため、<head>メタタグ生成タブを開きました。',
      };
    }
    const ldCheck = report.seoChecks.find((c) => c.id === 'structured-data');
    if (ldCheck && (ldCheck.status === 'fail' || ldCheck.status === 'warn')) {
      return {
        tab: 'jsonld',
        reason:
          '構造化データ（JSON-LD）が未検出または構文エラーのため、JSON-LD作成タブを開きました。',
      };
    }
  }
  return {
    tab: 'robots',
    reason: '現在の診断サイトのURL・タイトル情報を初期値に反映しています。',
  };
}

export type SpaFrameworkId = 'vite-react' | 'nextjs' | 'astro' | 'static-cms';

export function generateSpaFixPrompt(params: {
  framework: SpaFrameworkId;
  targetUrl: string;
  pageTitle: string;
  mainCharCount: number;
}): string {
  const url = params.targetUrl.trim() || '想定URL未入力';
  const title = params.pageTitle.trim() || '対象ページ';
  const frameworkInstructions: Record<SpaFrameworkId, string[]> = {
    'vite-react': [
      '対象環境: Vite + React（クライアント描画 SPA）',
      '1. 公開LP・記事・紹介ページなど検索・AI引用させたいページについて、ビルド時に静的HTMLを生成するプリレンダリング（vite-plugin-prerender / vite-ssg 等）または Express 側での SSR 出力を導入してください。',
      '2. まずは index.html 内の <title>・<meta name="description">・<link rel="canonical">・OGP タグをページ固有の値にし、<div id="root"> 内にも初期HTMLとして主要見出し（<h1>）と本文の要約テキストが出力される構成へ変更してください。',
      '3. 変更後、curl -sL で取得した素のHTML内に <h1> と主要本文テキストが含まれることを確認してください。',
    ],
    nextjs: [
      '対象環境: Next.js（App Router / Pages Router）',
      '1. 公開ページのルートコンポーネントから不要な "use client" を外し、Server Component（SSR または SSG）として初期HTMLに <h1> と本文テキストを出力してください。',
      '2. インタラクティブなボタンやフォーム部分だけを小さな Client Component に分離してください。',
      '3. export const metadata（または generateMetadata）でページ固有の title・description・canonical・OGP をサーバー側から出力してください。',
    ],
    astro: [
      '対象環境: Astro',
      '1. 記事本文や見出し（<h1>〜<h3>）は .astro コンポーネント側で静的HTMLとして直接レンダリングしてください。',
      '2. React / Vue 等のUI部品には client:only ではなく、必要な部品だけ client:visible / client:idle を使い、本文テキストがJavaScript依存にならないようにしてください。',
    ],
    'static-cms': [
      '対象環境: 静的HTML / CMS / ノーコード（WordPress・Shopify・STUDIO・Wix等）',
      '1. 本文テキストが画像（バナー画像内の文字）や外部JavaScriptウィジェット読み込みだけになっていないか確認し、通常のテキスト要素（<h1>・<h2>・<p>）として配置してください。',
      '2. ページ表示後にJSで遅延読み込みしている商品説明やFAQがあれば、最初からHTML内に出力される設定へ切り替えてください。',
    ],
  };

  return [
    '# AI検索・SEO向け：初期HTML本文出力（SPA対策）の修正依頼',
    '',
    `対象ページ: ${title}（${url}）`,
    `観測値: 初期HTMLから抽出したメイン本文は ${params.mainCharCount}文字 です。まず表示後の本文と比較してください。`,
    '',
    '## 重要な本文がJavaScriptに依存すると確認できた場合の対応候補',
    ...frameworkInstructions[params.framework],
    '',
    '## 完了条件（確認方法）',
    '- ページの「ソースを表示（Ctrl+U / Cmd+Option+U）」で <h1> と主要な本文テキストが確認できること',
    '- 既存の画面デザインやボタン操作の挙動を壊さないこと',
    '',
  ].join('\n');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function generateMetaTagsSnippet(config: MetaTagGeneratorConfig): string {
  const title = config.title.trim();
  const description = config.description.trim();
  const canonicalUrl = config.canonicalUrl.trim();
  const ogImageUrl = config.ogImageUrl.trim();
  const siteName = config.siteName.trim();
  const card = config.twitterCard;
  if (![title, description, canonicalUrl, ogImageUrl, siteName].some(Boolean)) return '';
  const lines: string[] = [];
  if (title) lines.push(`<title>${escapeHtmlText(title)}</title>`, `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`);
  if (description) lines.push(`<meta name="description" content="${escapeHtmlAttr(description)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(description)}" />`);
  if (canonicalUrl) lines.push(`<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`);
  const ogUrl = config.ogUrl?.trim() ?? canonicalUrl;
  if (ogUrl) lines.push(`<meta property="og:url" content="${escapeHtmlAttr(ogUrl)}" />`);
  lines.push(`<meta property="og:type" content="${escapeHtmlAttr(config.ogType || 'website')}" />`);

  if (siteName) {
    lines.push(`<meta property="og:site_name" content="${escapeHtmlAttr(siteName)}" />`);
  }
  if (ogImageUrl) {
    lines.push(`<meta property="og:image" content="${escapeHtmlAttr(ogImageUrl)}" />`);
  }

  lines.push(`<meta name="twitter:card" content="${escapeHtmlAttr(card)}" />`);
  if (title) lines.push(`<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`);
  if (description) lines.push(`<meta name="twitter:description" content="${escapeHtmlAttr(description)}" />`);
  if (ogImageUrl) {
    lines.push(`<meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}" />`);
  }

  return lines.join('\n') + '\n';
}

export function generateLlmsTxt(config: LlmsGeneratorConfig): string {
  const siteName = config.siteName.trim();
  if (!siteName) return '';
  const lines = ['# ' + siteName, ''];
  if (config.siteSummary.trim()) lines.push('> ' + config.siteSummary.trim(), '');
  const pages = config.pages.filter(p => p.title.trim() && p.url.trim());
  if (pages.length) lines.push('## 主要ページ', '');
  for (const page of pages) {
    let url = page.url.trim();
    if (config.siteOrigin.trim()) {
      try { url = new URL(url, config.siteOrigin).href; } catch { continue; }
    }
    lines.push('- [' + page.title.trim() + '](' + url + ')' + (page.description.trim() ? ': ' + page.description.trim() : ''));
  }
  return lines.join('\n') + '\n';
}

export function generateJsonLdSnippet(config: JsonLdGeneratorConfig): string {
  const url = config.siteUrl.trim();
  const siteName = config.siteName.trim();
  let payload: Record<string, unknown>;
  const named = (type: string, name: string) => ({ '@type': type, name });
  switch (config.template) {
    case 'Organization':
      if (!siteName) return '';
      payload = { ...named('Organization', siteName), url: url || undefined, logo: config.logoUrl.trim() || undefined };
      break;
    case 'Article':
      if (!config.articleHeadline.trim()) return '';
      payload = { '@type': 'Article', headline: config.articleHeadline.trim(),
        description: config.articleDescription.trim() || undefined,
        image: config.articleImageUrl.trim() ? [config.articleImageUrl.trim()] : undefined,
        author: config.authorName.trim() ? named('Person', config.authorName.trim()) : undefined,
        publisher: siteName ? named('Organization', siteName) : undefined,
        datePublished: config.datePublished || undefined, dateModified: config.dateModified || undefined,
        mainEntityOfPage: url || undefined };
      break;
    case 'Product': {
      if (!config.productName.trim()) return '';
      const price = config.productPrice.trim();
      const currency = config.productCurrency.trim().toUpperCase();
      if (price && (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(price) || !/^[A-Z]{3}$/.test(currency))) return '';
      payload = { ...named('Product', config.productName.trim()), description: config.productDescription.trim() || undefined,
        image: config.productImageUrl.trim() ? [config.productImageUrl.trim()] : undefined,
        offers: price ? { '@type': 'Offer', url: url || undefined, price: price.replace(/,/g, ''), priceCurrency: currency,
          availability: config.productAvailability ? 'https://schema.org/' + config.productAvailability : undefined } : undefined };
      break;
    }
    case 'BreadcrumbList': {
      const crumbs = config.breadcrumbs.filter(b => b.name.trim() && b.url.trim());
      if (!crumbs.length) return '';
      payload = { '@type': 'BreadcrumbList', itemListElement: crumbs.map((b, i) => ({
        '@type': 'ListItem', position: i + 1, name: b.name.trim(), item: b.url.trim() })) };
      break;
    }
    case 'FAQPage': {
      const faqs = config.faqs.filter(f => f.question.trim() && f.answer.trim());
      if (!faqs.length) return '';
      payload = { '@type': 'FAQPage', mainEntity: faqs.map(f => ({
        '@type': 'Question', name: f.question.trim(), acceptedAnswer: { '@type': 'Answer', text: f.answer.trim() } })) };
      break;
    }
  }
  payload = { '@context': 'https://schema.org', ...payload };

  // Escape </script> defensively so generated HTML snippet is always safe to embed
  const safeJson = JSON.stringify(payload, null, 2).replace(/<\//g, '<\\/');
  return `<script type="application/ld+json">\n${safeJson}\n</script>`;
}

export function generateInspectionMarkdown(report: InspectionReport): string {
  const seoStatusLabel = (s: string) => {
    if (s === 'pass') return 'OK';
    if (s === 'warn') return '確認推奨';
    if (s === 'fail') return '要対応';
    return '情報';
  };
  const botStatusLabel = (s: string) => {
    if (s === 'allowed') return '許可';
    if (s === 'unspecified') return '許可（記載なし）';
    if (s === 'blocked') return '拒否';
    if (s === 'unknown') return '判定不能';
    return '情報';
  };
  const escapePipe = (val: string) => val.replace(/\|/g, '\\|');

  const summary = buildPlainSummary(report);
  const mainChars = report.rawText.mainContentCharCount ?? report.rawText.visibleCharCount;

  const lines: string[] = [
    `# SEO・AIクローラー技術診断レポート`,
    '',
    `> **要約**: ${summary.headline} — ${summary.detail}`,
    '',
    `- **対象URL**: ${reportTargetLabel(report)}`,
    `- **診断日時**: ${new Date(report.inspectedAt).toLocaleString('ja-JP')}`,
    report.isManual
      ? `- **解析方式**: 貼り付けたコードをCrawlLensサーバーで解析`
      : `- **HTTPステータス**: ${report.httpStatus}（応答時間 ${report.responseTimeMs}ms / リダイレクト ${report.redirectCount}回）`,
  ];

  if (!isCurrentReport(report)) return lines.join('\n');
  if (report.htmlUnavailable || report.wafBlocked) {
    lines.push(`- **HTML解析**: 取得制限または非HTML応答のため未計測`);
  } else {
    lines.push(
      `- **基本項目**: ${report.seoSummary.criticalPass} / ${report.seoSummary.criticalTotal} 件確認（要確認・要対応 ${report.seoSummary.criticalIssues}件）`,
      `- **補助項目**: ${report.seoSummary.recommendedPass} / ${report.seoSummary.recommendedTotal} クリア（ヒント ${report.seoSummary.recommendedHints}件）`,
      `- **構造化データ（JSON-LD）**: ${report.jsonLd.validCount}件（${report.jsonLd.detectedTypes.join(', ') || '未検出'}）`,
      `- **初期HTMLメイン本文**: ${mainChars.toLocaleString('ja-JP')}文字（ページ全体 ${report.rawText.visibleCharCount.toLocaleString('ja-JP')}文字）`
    );
  }

  lines.push(
    `- **従来検索ボットの設定上の許可**: ${formatBotCount(report.robots.summary.searchAllowed, report.robots.summary.searchTotal)}`,
    `- **AI検索・引用ボットの設定上の許可**: ${formatBotCount(report.robots.summary.aiSearchAllowed, report.robots.summary.aiSearchTotal)}`,
    `- **ユーザー操作時取得ボットの設定上の許可**: ${formatBotCount(report.robots.summary.aiUserAllowed, report.robots.summary.aiUserTotal)}`,
    `- **学習・データ利用の拒否指定**: ${formatBotCount(report.robots.summary.aiTrainingBlocked, report.robots.summary.aiTrainingTotal)}`,
    `- **llms.txt（任意規格）**: ${llmsLabel(report.llmsTxt, report.isManual)}`,
    '',
    '- **サイトマップ**: ' + sitemapLabel(report.sitemap, report.isManual),
    '',
    '## 1. AIクローラー・検索ボット設定（robots.txt）',
    '',
    '| ボット名 | User-Agent | 役割 | robots.txt 上の指定 | 該当ルール | 設定の対象 |',
    '| :--- | :--- | :--- | :--- | :--- | :--- |'
  );

  for (const bot of report.robots.bots) {
    lines.push(
      `| ${escapePipe(bot.name)} | \`${escapePipe(bot.userAgent)}\` | ${escapePipe(bot.roleLabel)} | ${botStatusLabel(bot.status)} | ${escapePipe(bot.matchedRule ?? bot.note)} | ${escapePipe(botPolicyNote(bot.userAgent))} |`
    );
  }

  if (!report.htmlUnavailable && !report.wafBlocked) {
    lines.push('', '## 2. 基本チェック（5項目）', '');
    for (const item of report.seoChecks.filter((c) => c.priority === 'critical')) {
      lines.push(`- **[${seoStatusLabel(item.status)}] ${item.label}**: ${item.observed}`);
      lines.push(`  - ${item.guidance}`);
    }

    lines.push('', '## 3. 補助チェック（5項目）', '');
    for (const item of report.seoChecks.filter((c) => c.priority === 'recommended')) {
      lines.push(`- **[${seoStatusLabel(item.status)}] ${item.label}**: ${item.observed}`);
      lines.push(`  - ${item.guidance}`);
    }
  }

  lines.push(
    '',
    '---',
    report.isManual
      ? '*貼り付けたコードを解析した結果です。対象サイトの配信状況は計測していません。*'
      : '*本レポートは対象URLの公開HTML・robots.txt・llms.txtから取得した技術的事実の記録であり、検索順位やAI引用を保証するものではありません。*'
  );

  return lines.join('\n');
}

function severityRank(status: CheckSeverity): number {
  if (status === 'pass') return 3;
  if (status === 'info') return 2;
  if (status === 'warn') return 1;
  return 0; // fail
}

export function compareReports(
  previous: InspectionReport,
  current: InspectionReport
): ReportDiff {
  const improvedSeo: ReportSeoDiff[] = [];
  const regressedSeo: ReportSeoDiff[] = [];

  if ((current.isManual && !current.inputUrl) || previous.finalUrl !== current.finalUrl || Boolean(previous.isManual) !== Boolean(current.isManual) ||
      !isCurrentReport(previous) || !isCurrentReport(current)) {
    return { previousInspectedAt: previous.inspectedAt, hasChanges: false, improvedSeo, regressedSeo,
      botChanges: [], llmsChange: null, jsonLdDelta: 0, rawTextCharDelta: null };
  }
  const prevUnavailable = Boolean(previous.htmlUnavailable || previous.wafBlocked);
  const currUnavailable = Boolean(current.htmlUnavailable || current.wafBlocked);

  if (!prevUnavailable && !currUnavailable) {
    const prevMap = new Map(previous.seoChecks.map((c) => [c.id, c]));
    for (const currCheck of current.seoChecks) {
      const prevCheck = prevMap.get(currCheck.id);
      if (!prevCheck || prevCheck.status === currCheck.status || prevCheck.status === 'info' || currCheck.status === 'info') continue;
      if (severityRank(currCheck.status) > severityRank(prevCheck.status)) {
        improvedSeo.push({
          id: currCheck.id,
          label: currCheck.label,
          from: prevCheck.status,
          to: currCheck.status,
        });
      } else if (severityRank(currCheck.status) < severityRank(prevCheck.status)) {
        regressedSeo.push({
          id: currCheck.id,
          label: currCheck.label,
          from: prevCheck.status,
          to: currCheck.status,
        });
      }
    }
  }

  const prevBots = new Map(previous.robots.bots.map((b) => [b.userAgent, b]));
  const botChanges: ReportBotDiff[] = [];
  for (const currBot of current.robots.bots) {
    const prevBot = prevBots.get(currBot.userAgent);
    if (!prevBot || prevBot.status === 'unknown' || currBot.status === 'unknown') continue;
    // Normalize 'unspecified' and 'allowed' difference only when actual status changes
    const prevBlocked = prevBot.status === 'blocked';
    const currBlocked = currBot.status === 'blocked';
    if (prevBlocked !== currBlocked) {
      botChanges.push({
        userAgent: currBot.userAgent,
        name: currBot.name,
        from: prevBot.status,
        to: currBot.status,
      });
    }
  }

  let llmsChange: 'added' | 'removed' | null = null;
  const oldState = assetState(previous.llmsTxt, previous.isManual);
  const newState = assetState(current.llmsTxt, current.isManual);
  if (oldState === 'missing' && newState === 'found') llmsChange = 'added';
  if (oldState === 'found' && newState === 'missing') llmsChange = 'removed';

  const jsonLdDelta =
    !prevUnavailable && !currUnavailable
      ? current.jsonLd.validCount - previous.jsonLd.validCount
      : 0;

  const rawTextCharDelta =
    !prevUnavailable && !currUnavailable
      ? current.rawText.visibleCharCount - previous.rawText.visibleCharCount
      : null;

  const hasChanges =
    improvedSeo.length > 0 ||
    regressedSeo.length > 0 ||
    botChanges.length > 0 ||
    llmsChange !== null ||
    jsonLdDelta !== 0;

  return {
    previousInspectedAt: previous.inspectedAt,
    hasChanges,
    improvedSeo,
    regressedSeo,
    botChanges,
    llmsChange,
    jsonLdDelta,
    rawTextCharDelta,
  };
}

export function generateHandoffMemo(report: InspectionReport): string {
  const summary = buildPlainSummary(report);
  const htmlUnavailable = Boolean(report.htmlUnavailable || report.wafBlocked);
  const blockedSearch = getBlockedSearchBots(report.robots);
  const criticalIssues = htmlUnavailable
    ? []
    : report.seoChecks.filter(
        (c) => c.status === 'fail' || c.priority === 'critical' && c.status === 'warn'
      );
  const recommendedHints = htmlUnavailable
    ? []
    : report.seoChecks.filter(
        (c) => c.priority === 'recommended' && c.status === 'warn'
      );

  const lines: string[] = [
    `【SEO・AI検索クローラー設定の確認依頼】`,
    `対象URL：${reportTargetLabel(report)}`,
    `確認日時：${new Date(report.inspectedAt).toLocaleString('ja-JP')}`,
    `概要：${summary.headline}`,
    '',
  ];

  if (!isCurrentReport(report)) return [...lines, historicalNote].join('\n');
  const route = redirectCrawlIssue(report.redirectChain);
  const sitemapInvalid = report.sitemap.state === 'invalid';
  if (route || sitemapInvalid || blockedSearch.length > 0 || criticalIssues.length > 0 || report.robots.summary.searchAllowed === null) {
    lines.push('■ 優先して確認・相談したい項目');
    if (route) lines.push('- ' + route.detail);
    if (sitemapInvalid) lines.push('- サイトマップの形式を確認してください。対象：' + report.sitemap.url);
    if (report.robots.summary.searchAllowed === null) {
      lines.push(`- 判定不能：${robotsEvidenceNote(report.robots, report.isManual)}`);
    }
    if (blockedSearch.length > 0) {
      lines.push(
        `- robots.txt で検索ボット（${blockedSearch
          .map((b) => b.userAgent)
          .join(', ')}）の巡回を拒否しています。このページを巡回させたい場合は、該当するルールを見直してください。`
      );
    }
    for (const item of criticalIssues) {
      lines.push(`- ${item.label}（現状：${item.observed}）`);
      lines.push(`  → ${item.guidance}`);
    }
    lines.push('');
  } else if (htmlUnavailable) {
    lines.push(
      '■ 確認事項',
      `- 対象URLのHTML本文を取得できませんでした（${report.htmlUnavailableReason ?? 'WAFまたは応答制限'}）。公開前の確認や詳細チェックが必要な場合は、HTMLとrobots.txtのソース共有をお願いします。`,
      ''
    );
  } else {
    lines.push(
      '■ 優先確認項目',
      '- 確認できた基本項目と検索巡回の指定に、優先して見直す項目はありません。',
      ''
    );
  }

  if (recommendedHints.length > 0) {
    lines.push('■ 余裕があれば整えたい推奨項目（必須ではありません）');
    for (const item of recommendedHints) {
      lines.push(`- ${item.label}（現状：${item.observed}）`);
    }
    lines.push('');
  }

  lines.push('llms.txt：' + llmsLabel(report.llmsTxt, report.isManual), 'サイトマップ：' + sitemapLabel(report.sitemap, report.isManual), '');
  lines.push(
    report.isManual
      ? '貼り付けたコードを解析した結果です。対象サイトの配信状況は計測していません。'
      : '※ 公開されているHTML・robots.txt・llms.txtの技術設定のみを確認した結果です（検索順位やAI引用を保証するものではありません）。'
  );

  return lines.join('\n');
}

export const SAMPLE_REPORTS: Record<'healthy' | 'blocked-spa', InspectionReport> = {
  healthy: {
    id: 'demo-healthy',
    isDemo: true,
    analysisVersion: ANALYSIS_VERSION,
    demoLabel: 'サンプル結果：設定例（学習拒否 × AI検索許可）',
    inspectedAt: '2026-11-28T12:00:00.000Z',
    inputUrl: 'https://docs.example-studio.jp/guide/web-architecture',
    finalUrl: 'https://docs.example-studio.jp/guide/web-architecture',
    origin: 'https://docs.example-studio.jp',
    httpStatus: 200,
    redirectCount: 0,
    responseTimeMs: 142,
    contentType: 'text/html; charset=utf-8',
    wafBlocked: false,
    wafNotice: null,
    htmlUnavailable: false,
    htmlUnavailableReason: null,
    meta: {
      title: 'Web技術ガイド：検索エンジンとAIクローラーへの適切な公開設計 | Example Studio',
      titleLength: 45,
      description:
        '従来検索とAI検索ボットの違い、robots.txtでの学習・検索の切り分け方法、構造化データと静的HTML配信の基本を技術仕様ベースで解説します。',
      descriptionLength: 76,
      canonical: 'https://docs.example-studio.jp/guide/web-architecture',
      metaRobots: 'index, follow',
      xRobotsTag: null,
      htmlLang: 'ja',
      viewport: 'width=device-width, initial-scale=1.0',
      ogType: 'article',
      ogUrl: 'https://docs.example-studio.jp/guide/web-architecture',
      ogTitle: 'Web技術ガイド：検索エンジンとAIクローラーへの適切な公開設計',
      ogDescription: 'robots.txtでのAI学習拒否とAI検索許可の使い分けを仕様ベースで解説。',
      ogImage: 'https://docs.example-studio.jp/og/web-architecture.png',
      twitterCard: 'summary_large_image',
      h1Count: 1,
      headings: [
        { level: 1, text: '検索エンジンとAIクローラーへの適切な公開設計' },
        { level: 2, text: '1. AI検索ボットとモデル学習ボットの違い' },
        { level: 3, text: 'OAI-SearchBot と GPTBot の役割分担' },
        { level: 2, text: '2. JavaScriptに依存しない初期HTML出力' },
        { level: 2, text: '3. 構造化データ（Article / FAQPage）の実装例' },
      ],
      imageTotal: 4,
      imageWithAlt: 4,
      imageMissingAlt: 0,
    },
    seoChecks: [
      { id: 'https', priority: 'critical', category: 'index', label: 'HTTPS暗号化通信', status: 'pass', observed: 'HTTPSで配信中', guidance: 'この例では最終URLにHTTPSで到達しています。' },
      { id: 'indexability', priority: 'critical', category: 'index', label: '検索登録への制限', status: 'pass', observed: '制限なし（index, follow）', guidance: 'ページ単位のインデックス拒否設定は見つかりませんでした。' },
      { id: 'title', priority: 'critical', category: 'meta', label: 'titleタグの設定と長さ', status: 'pass', observed: '45文字「Web技術ガイド：検索エンジンとAIクローラーへの適切な公開設計 | Example Studio」', guidance: 'CrawlLensの編集目安に収まっています。' },
      { id: 'h1', priority: 'critical', category: 'structure', label: 'H1見出し構造', status: 'pass', observed: 'H1が1個（H1〜H3計5個）', guidance: '主見出しH1が1つに整理されています。' },
      { id: 'no-js-text', priority: 'critical', category: 'structure', label: '初期HTMLのメイン本文', status: 'pass', observed: '初期HTMLのメイン本文 3,180文字（テキスト比率 34.2%）', guidance: 'JavaScriptを実行しないクローラーでも初期HTMLから本文テキストを読み取れる状態です。' },
      { id: 'description', priority: 'recommended', category: 'meta', label: 'meta descriptionの設定', status: 'pass', observed: '76文字', guidance: 'CrawlLensの編集目安に収まっています。' },
      { id: 'canonical', priority: 'recommended', category: 'index', label: 'canonical（正規URL）宣言', status: 'pass', observed: 'https://docs.example-studio.jp/guide/web-architecture', guidance: '正規URLが明示されており、URL重複の誤認を防げます。' },
      { id: 'lang-viewport', priority: 'recommended', category: 'structure', label: '言語宣言（lang）とモバイル対応（viewport）', status: 'pass', observed: 'lang="ja" / viewport: あり', guidance: '言語指定とモバイルビューポートが適切に設定されています。' },
      { id: 'ogp', priority: 'recommended', category: 'social', label: 'OGP・SNS共有メタデータ', status: 'pass', observed: 'og:title・type・image・urlを検出', guidance: 'X・LINE・Slack等でリンク共有した際にカード表示される基本タグが揃っています。' },
      { id: 'structured-data', priority: 'recommended', category: 'structure', label: '構造化データ（JSON-LD / Schema.org）', status: 'pass', observed: '2件検出（Article, FAQPage）', guidance: 'JSONの構文とSchema.orgの型を確認しました。' },
    ],
    seoSummary: {
      pass: 10,
      warn: 0,
      fail: 0,
      total: 10,
      criticalPass: 5,
      criticalIssues: 0,
      criticalTotal: 5,
      recommendedPass: 5,
      recommendedHints: 0,
      recommendedTotal: 5,
    },
    robots: {
      url: 'https://docs.example-studio.jp/robots.txt',
      found: true,
      httpStatus: 200,
      error: null,
      rawSnippet:
        'User-agent: *\nAllow: /\n\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /\n\nUser-agent: Claude-SearchBot\nAllow: /\n\nUser-agent: ChatGPT-User\nAllow: /\n\nUser-agent: Claude-User\nAllow: /\n\nUser-agent: Perplexity-User\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /\n\nUser-agent: Google-Extended\nDisallow: /\n\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: Applebot-Extended\nDisallow: /\n\nSitemap: https://docs.example-studio.jp/sitemap.xml',
      sitemaps: ['https://docs.example-studio.jp/sitemap.xml'],
      bots: [
        { userAgent: 'Googlebot', name: 'Google 検索', provider: 'Google', role: 'search', roleLabel: '従来検索', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
        { userAgent: 'Bingbot', name: 'Bing / Copilot 検索', provider: 'Microsoft', role: 'search', roleLabel: '従来検索', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
        { userAgent: 'OAI-SearchBot', name: 'ChatGPT 検索', provider: 'OpenAI', role: 'ai-search', roleLabel: 'AI検索・引用', status: 'allowed', matchedAgent: 'OAI-SearchBot', matchedRule: 'Allow: /', note: 'OAI-SearchBot のルール（Allow: /）により許可' },
        { userAgent: 'PerplexityBot', name: 'Perplexity 検索', provider: 'Perplexity', role: 'ai-search', roleLabel: 'AI検索・引用', status: 'allowed', matchedAgent: 'PerplexityBot', matchedRule: 'Allow: /', note: 'PerplexityBot のルール（Allow: /）により許可' },
        { userAgent: 'Claude-SearchBot', name: 'Claude Web検索', provider: 'Anthropic', role: 'ai-search', roleLabel: 'AI検索・引用', status: 'allowed', matchedAgent: 'Claude-SearchBot', matchedRule: 'Allow: /', note: 'Claude-SearchBot のルール（Allow: /）により許可' },
        { userAgent: 'ChatGPT-User', name: 'ChatGPT ユーザー取得', provider: 'OpenAI', role: 'ai-user', roleLabel: 'ユーザー操作時取得', status: 'allowed', matchedAgent: 'ChatGPT-User', matchedRule: 'Allow: /', note: 'ChatGPT-User のルール（Allow: /）により許可' },
        { userAgent: 'Claude-User', name: 'Claude ユーザー取得', provider: 'Anthropic', role: 'ai-user', roleLabel: 'ユーザー操作時取得', status: 'allowed', matchedAgent: 'Claude-User', matchedRule: 'Allow: /', note: 'Claude-User のルール（Allow: /）により許可' },
        { userAgent: 'Perplexity-User', name: 'Perplexity ユーザー取得', provider: 'Perplexity', role: 'ai-user', roleLabel: 'ユーザー操作時取得', status: 'allowed', matchedAgent: 'Perplexity-User', matchedRule: 'Allow: /', note: 'Perplexity-User のルール（Allow: /）により許可' },
        { userAgent: 'GPTBot', name: 'OpenAI モデル学習', provider: 'OpenAI', role: 'ai-training', roleLabel: 'AI学習・生成AI利用', status: 'blocked', matchedAgent: 'GPTBot', matchedRule: 'Disallow: /', note: 'GPTBot のルール（Disallow: /）により巡回拒否' },
        { userAgent: 'ClaudeBot', name: 'Anthropic モデル学習', provider: 'Anthropic', role: 'ai-training', roleLabel: 'AI学習・生成AI利用', status: 'blocked', matchedAgent: 'ClaudeBot', matchedRule: 'Disallow: /', note: 'ClaudeBot のルール（Disallow: /）により巡回拒否' },
        { userAgent: 'Google-Extended', name: 'Google 生成AI製品の利用管理', provider: 'Google', role: 'ai-training', roleLabel: 'AI学習・生成AI利用', status: 'blocked', matchedAgent: 'Google-Extended', matchedRule: 'Disallow: /', note: 'Google-Extended のルール（Disallow: /）により巡回拒否' },
        { userAgent: 'CCBot', name: 'Common Crawl', provider: 'Common Crawl', role: 'ai-training', roleLabel: 'AI学習・生成AI利用', status: 'blocked', matchedAgent: 'CCBot', matchedRule: 'Disallow: /', note: 'CCBot のルール（Disallow: /）により巡回拒否' },
        { userAgent: 'Applebot-Extended', name: 'Apple AI 学習管理', provider: 'Apple', role: 'ai-training', roleLabel: 'AI学習・生成AI利用', status: 'blocked', matchedAgent: 'Applebot-Extended', matchedRule: 'Disallow: /', note: 'Applebot-Extended のルール（Disallow: /）により巡回拒否' },
      ],
      summary: {
        searchAllowed: 2,
        searchTotal: 2,
        aiSearchAllowed: 3,
        aiSearchTotal: 3,
        aiUserAllowed: 3,
        aiUserTotal: 3,
        aiTrainingBlocked: 5,
        aiTrainingTotal: 5,
        hasAccidentalAiSearchBlock: false,
      },
    },
    llmsTxt: {
      url: 'https://docs.example-studio.jp/llms.txt',
      found: true,
      state: 'found',
      fullTxtState: 'found',
      httpStatus: 200,
      isLikelyHtmlFallback: false,
      fullTxtFound: true,
      title: 'Example Studio Docs',
      summaryLine: 'Webフロントエンドと検索クローラー最適化の技術ドキュメント集です。',
      linkCount: 6,
      byteLength: 840,
      rawSnippet:
        '# Example Studio Docs\n\n> Webフロントエンドと検索クローラー最適化の技術ドキュメント集です。\n\n## 主要ガイド\n- [Web技術ガイド](https://docs.example-studio.jp/guide/web-architecture): 検索エンジンとAIボットの設計原則\n- [構造化データリファレンス](https://docs.example-studio.jp/guide/json-ld): Article・FAQPageの実装例',
      note: '有効なMarkdown形式の llms.txt を検出しました（リンク 6 件）。',
    },
    sitemap: {
      url: 'https://docs.example-studio.jp/sitemap.xml',
      found: true,
      httpStatus: 200,
      isXml: true,
      urlEntryCount: 48,
      sitemapEntryCount: 0,
      source: 'robots.txt',
    },
    rawText: {
      visibleCharCount: 3420,
      mainContentCharCount: 3180,
      wordEstimate: 512,
      htmlByteLength: 28400,
      textToHtmlRatio: 34.2,
      suspectedClientOnlySpa: false,
      spaReason: null,
      excerpt:
        '検索エンジンとAIクローラーへの適切な公開設計 1. AI検索ボットとモデル学習ボットの違い 近年、ChatGPT SearchやPerplexityなどのAI検索は、モデル学習用のクローラー（GPTBot等）とは別のUser-Agent（OAI-SearchBot等）を使って検索結果の出典リンクを収集しています。robots.txtでこれらを区別して記述することで、学習利用を制御しながら検索露出を維持できます。',
    },
    jsonLd: {
      count: 2,
      validCount: 2,
      detectedTypes: ['Article', 'FAQPage'],
      items: [
        {
          index: 1,
          valid: true,
          types: ['Article'],
          hasAuthor: true,
          hasDatePublished: true,
          hasDateModified: true,
          hasHeadlineOrName: true,
          rawPreview: '{"@context":"https://schema.org","@type":"Article","headline":"検索エンジンとAIクローラーへの適切な公開設計","datePublished":"2026-08-10","dateModified":"2026-11-15"}',
        },
        {
          index: 2,
          valid: true,
          types: ['FAQPage'],
          hasAuthor: false,
          hasDatePublished: false,
          hasDateModified: false,
          hasHeadlineOrName: false,
          rawPreview: '{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"llms.txtは必須ですか？"}]}',
        },
      ],
    },
  },
  'blocked-spa': {
    id: 'demo-blocked-spa',
    isDemo: true,
    analysisVersion: ANALYSIS_VERSION,
    demoLabel: 'サンプル結果：よくある課題例（AI検索誤ブロック＋JS依存SPA）',
    inspectedAt: '2026-11-28T12:00:00.000Z',
    inputUrl: 'https://shop-demo.example.jp/products/desk',
    finalUrl: 'https://shop-demo.example.jp/products/desk',
    origin: 'https://shop-demo.example.jp',
    httpStatus: 200,
    redirectCount: 0,
    responseTimeMs: 318,
    contentType: 'text/html; charset=utf-8',
    wafBlocked: false,
    wafNotice: null,
    htmlUnavailable: false,
    htmlUnavailableReason: null,
    meta: {
      title: 'Shop Demo',
      titleLength: 9,
      description: '',
      descriptionLength: 0,
      canonical: null,
      metaRobots: null,
      xRobotsTag: null,
      htmlLang: null,
      viewport: 'width=device-width, initial-scale=1.0',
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
    seoChecks: [
      { id: 'https', priority: 'critical', category: 'index', label: 'HTTPS暗号化通信', status: 'pass', observed: 'HTTPSで配信中', guidance: 'この例では最終URLにHTTPSで到達しています。' },
      { id: 'indexability', priority: 'critical', category: 'index', label: '検索登録への制限', status: 'pass', observed: 'noindex指定なし（インデックス許可）', guidance: 'ページ単位のインデックス拒否設定は見つかりませんでした。' },
      { id: 'title', priority: 'critical', category: 'meta', label: 'titleタグの設定と長さ', status: 'warn', observed: '9文字「Shop Demo」', guidance: 'やや短めです。ページ内容が具体的に伝わる語句を含めると親切です。' },
      { id: 'h1', priority: 'critical', category: 'structure', label: 'H1見出し構造', status: 'warn', observed: '名前のあるH1なし', guidance: 'ページの主題を表す<h1>見出しがありません。検索ボットやAIの主題把握のため設置をおすすめします。' },
      { id: 'no-js-text', priority: 'critical', category: 'structure', label: '初期HTMLのメイン本文', status: 'fail', observed: 'メイン本文 0文字（ページ全体 32文字・比率 1.1%）', guidance: '素のHTMLに含まれる本文テキストが極端に少なく、JavaScript実行後に描画されるSPA構造の可能性があります。JSを実行しないAI検索ボットには本文がほとんど読まれない場合があります。' },
      { id: 'description', priority: 'recommended', category: 'meta', label: 'meta descriptionの設定', status: 'warn', observed: '未設定', guidance: '必須ではありませんが、要約文を設定すると検索結果や引用時の文脈把握に役立ちます。' },
      { id: 'canonical', priority: 'recommended', category: 'index', label: 'canonical（正規URL）宣言', status: 'warn', observed: '未設定', guidance: 'パラメータ付きURL等での重複評価を防ぐため、<link rel="canonical">の設定が推奨されます。' },
      { id: 'lang-viewport', priority: 'recommended', category: 'structure', label: '言語宣言（lang）とモバイル対応（viewport）', status: 'warn', observed: 'lang="未設定" / viewport: あり', guidance: '<html lang="ja"> と <meta name="viewport"> を揃えるとモバイル表示と言語判定が安定します。' },
      { id: 'ogp', priority: 'recommended', category: 'social', label: 'OGP・SNS共有メタデータ', status: 'warn', observed: 'og:title・type・image・urlを確認できず', guidance: 'og:title / og:type / og:image / og:url を揃えるとSNS・チャット共有時の視認性が高まります。' },
      { id: 'structured-data', priority: 'recommended', category: 'structure', label: '構造化データ（JSON-LD / Schema.org）', status: 'warn', observed: '未検出', guidance: '必須ではありませんが、Organization / Article / FAQPage 等のJSON-LDがあるとロボットが著者や更新日を正確に解釈しやすくなります。' },
    ],
    seoSummary: {
      pass: 2,
      warn: 7,
      fail: 1,
      total: 10,
      criticalPass: 2,
      criticalIssues: 3,
      criticalTotal: 5,
      recommendedPass: 0,
      recommendedHints: 5,
      recommendedTotal: 5,
    },
    robots: {
      url: 'https://shop-demo.example.jp/robots.txt',
      found: true,
      httpStatus: 200,
      error: null,
      rawSnippet:
        'User-agent: *\nAllow: /\n\nUser-agent: OAI-SearchBot\nDisallow: /\n\nUser-agent: PerplexityBot\nDisallow: /\n\nUser-agent: GPTBot\nDisallow: /',
      sitemaps: [],
      bots: [
        { userAgent: 'Googlebot', name: 'Google 検索', provider: 'Google', role: 'search', roleLabel: '従来検索', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
        { userAgent: 'Bingbot', name: 'Bing / Copilot 検索', provider: 'Microsoft', role: 'search', roleLabel: '従来検索', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
        { userAgent: 'OAI-SearchBot', name: 'ChatGPT 検索', provider: 'OpenAI', role: 'ai-search', roleLabel: 'AI検索・引用', status: 'blocked', matchedAgent: 'OAI-SearchBot', matchedRule: 'Disallow: /', note: 'OAI-SearchBot のルール（Disallow: /）により巡回拒否' },
        { userAgent: 'PerplexityBot', name: 'Perplexity 検索', provider: 'Perplexity', role: 'ai-search', roleLabel: 'AI検索・引用', status: 'blocked', matchedAgent: 'PerplexityBot', matchedRule: 'Disallow: /', note: 'PerplexityBot のルール（Disallow: /）により巡回拒否' },
        { userAgent: 'Claude-SearchBot', name: 'Claude Web検索', provider: 'Anthropic', role: 'ai-search', roleLabel: 'AI検索・引用', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
        { userAgent: 'ChatGPT-User', name: 'ChatGPT ユーザー取得', provider: 'OpenAI', role: 'ai-user', roleLabel: 'ユーザー操作時取得', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
        { userAgent: 'Claude-User', name: 'Claude ユーザー取得', provider: 'Anthropic', role: 'ai-user', roleLabel: 'ユーザー操作時取得', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
        { userAgent: 'Perplexity-User', name: 'Perplexity ユーザー取得', provider: 'Perplexity', role: 'ai-user', roleLabel: 'ユーザー操作時取得', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
        { userAgent: 'GPTBot', name: 'OpenAI モデル学習', provider: 'OpenAI', role: 'ai-training', roleLabel: 'AI学習・生成AI利用', status: 'blocked', matchedAgent: 'GPTBot', matchedRule: 'Disallow: /', note: 'GPTBot のルール（Disallow: /）により巡回拒否' },
        { userAgent: 'ClaudeBot', name: 'Anthropic モデル学習', provider: 'Anthropic', role: 'ai-training', roleLabel: 'AI学習・生成AI利用', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
        { userAgent: 'Google-Extended', name: 'Google 生成AI製品の利用管理', provider: 'Google', role: 'ai-training', roleLabel: 'AI学習・生成AI利用', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
        { userAgent: 'CCBot', name: 'Common Crawl', provider: 'Common Crawl', role: 'ai-training', roleLabel: 'AI学習・生成AI利用', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
        { userAgent: 'Applebot-Extended', name: 'Apple AI 学習管理', provider: 'Apple', role: 'ai-training', roleLabel: 'AI学習・生成AI利用', status: 'allowed', matchedAgent: '*', matchedRule: 'Allow: /', note: '* のルール（Allow: /）により許可' },
      ],
      summary: {
        searchAllowed: 2,
        searchTotal: 2,
        aiSearchAllowed: 1,
        aiSearchTotal: 3,
        aiUserAllowed: 3,
        aiUserTotal: 3,
        aiTrainingBlocked: 1,
        aiTrainingTotal: 5,
        hasAccidentalAiSearchBlock: true,
      },
    },
    llmsTxt: {
      url: 'https://shop-demo.example.jp/llms.txt',
      found: false,
      state: 'invalid',
      fullTxtState: 'missing',
      httpStatus: 200,
      isLikelyHtmlFallback: true,
      fullTxtFound: false,
      title: null,
      summaryLine: null,
      linkCount: 0,
      byteLength: 0,
      rawSnippet: '',
      note: '/llms.txt にアクセスすると通常のHTMLページ（SPAフォールバック等）が返されました。この応答からMarkdownの内容を確認できません。なお llms.txt は任意の新興規格であり必須ではありません。',
    },
    sitemap: {
      url: 'https://shop-demo.example.jp/sitemap.xml',
      found: false,
      httpStatus: 404,
      isXml: false,
      urlEntryCount: 0,
      source: 'default-path',
    },
    rawText: {
      visibleCharCount: 32,
      mainContentCharCount: 0,
      wordEstimate: 4,
      htmlByteLength: 2910,
      textToHtmlRatio: 1.1,
      suspectedClientOnlySpa: true,
      spaReason:
        '素のHTMLに含まれる本文テキストが極端に少なく、JavaScript実行後に描画されるSPA構造の可能性があります。JSを実行しないAI検索ボットには本文がほとんど読まれない場合があります。',
      excerpt: 'JavaScriptを有効にしてご利用ください。Loading...',
    },
    jsonLd: {
      count: 0,
      validCount: 0,
      detectedTypes: [],
      items: [],
    },
  },
};
