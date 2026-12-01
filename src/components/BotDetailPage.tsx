import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  XCircle,
} from 'lucide-react';
import { getAllMergedBotGuides, getBotGuideHref, type MergedBotGuide } from '../shared/botGuides';
import { copyTextToClipboard } from '../shared/generators';
import { extractWildcardDisallowPaths, generateRobotsTxt, parseRobotsTxt } from '../shared/robotsParser';
import { safeExternalHref } from '../shared/urlSecurity';
import { RichGlossaryText, TermTooltip } from './TermTooltip';

interface BotDetailPageProps {
  merged: MergedBotGuide;
  hasActiveReport: boolean;
  onSelectBotSlug: (slug: string | null) => void;
  onOpenRobotsGenerator: () => void;
  onBackToReport: () => void;
}

export function BotDetailPage({
  merged,
  hasActiveReport,
  onSelectBotSlug,
  onOpenRobotsGenerator,
  onBackToReport,
}: BotDetailPageProps) {
  const { definition, guide } = merged;
  const [snippetMode, setSnippetMode] = useState<'allow' | 'disallow'>(
    guide.defaultPolicyBadge === 'block-if-no-training' ? 'disallow' : 'allow'
  );
  const [source, setSource] = useState('');
  const [copied, setCopied] = useState(false);

  const allBots = getAllMergedBotGuides();
  const currentIndex = allBots.findIndex((item) => item.guide.slug === guide.slug);
  const prevBot = currentIndex > 0 ? allBots[currentIndex - 1] : null;
  const nextBot = currentIndex >= 0 && currentIndex < allBots.length - 1 ? allBots[currentIndex + 1] : null;

  const activeSnippet = source.trim()
    ? generateRobotsTxt({ preset: 'custom', existingText: source,
        disallowPaths: extractWildcardDisallowPaths(source), sitemapUrl: parseRobotsTxt(source).sitemaps[0] ?? '',
        botPolicies: { [definition.userAgent]: snippetMode }, includeComments: false })
    : snippetMode === 'allow' ? guide.robotsAllowSnippet : guide.robotsDisallowSnippet;
  const safeOfficialUrl = safeExternalHref(guide.officialDocUrl);

  const handleCopySnippet = async () => {
    if (await copyTextToClipboard(activeSnippet + '\n')) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, slug: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onSelectBotSlug(slug);
  };

  const policyTone =
    guide.defaultPolicyBadge === 'allow-recommended'
      ? 'text-emerald-700'
      : 'text-amber-700';

  return (
    <div className="space-y-6">
      {/* Top Return Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onSelectBotSlug(null)}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-[13.5px] font-semibold text-slate-600 hover:text-[#1D4ED8] whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          監視ボット13種の一覧へ戻る
        </button>

        {hasActiveReport && (
          <button
            type="button"
            onClick={onBackToReport}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            さきほどの診断レポートへ戻る
          </button>
        )}
      </div>

      {/* Hero Header Card */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
          <span className="font-semibold text-[#1D4ED8]">{definition.roleLabel}</span>
          <span aria-hidden="true">·</span>
          <span>提供元：{definition.provider}</span>
          <span aria-hidden="true">·</span>
          <span>
            {guide.isControlToken ? 'robots.txt 制御トークン' : 'クローラー User-Agent'}
          </span>
          <span aria-hidden="true">·</span>
          <span className={`font-semibold ${policyTone}`}>{guide.defaultPolicyLabel}</span>
        </div>

        <h1 className="report-title mt-3 text-slate-900">
          <span className="font-mono">{definition.userAgent}</span>
          <span className="mt-1 block text-lg font-semibold text-slate-600 sm:mt-0 sm:ml-2.5 sm:inline sm:text-xl">
            （{definition.name}）とは？
          </span>
        </h1>

        <p className="mt-3 max-w-[42em] text-[15px] leading-[1.8] text-slate-700">
          <RichGlossaryText text={guide.oneLineSummary} />
        </p>
        <p className="mt-2.5 text-xs text-slate-600">
          ※ 本文中の点線つき専門用語は、カーソルを合わせる（スマホはタップ）と解説が表示されます。
        </p>
      </section>

      {/* Main Editorial Reading Column + Sticky Quick-Reference Sidebar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left 8 Columns: Deep-Dive Beginner-Friendly Guide */}
        <article className="bot-guide-article overflow-hidden rounded-xl border border-slate-200/90 bg-white divide-y divide-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-8">
          {/* 01. What is it? */}
          <section className="p-6 sm:p-7 space-y-3">
            <h2 className="text-[16.5px] font-bold text-slate-900">
              <span className="mr-2 font-mono text-sm font-semibold text-slate-400">01.</span>
              これって何なの？（正体と仕組み）
            </h2>
            <p className="text-[14.5px] leading-[1.85] text-slate-700">
              <RichGlossaryText text={guide.whatIsIt} />
            </p>
            <div className="rounded-lg border border-slate-200/80 bg-[#FAFBFD] px-4.5 py-3.5 text-[13.5px] leading-[1.8] text-slate-700">
              <div className="text-xs font-semibold text-slate-500">裏側での動き方</div>
              <p className="mt-1">
                <RichGlossaryText text={guide.howItWorksPlain} />
              </p>
            </div>
          </section>

          {/* 02. Allowed vs Blocked */}
          <section className="p-6 sm:p-7 space-y-4">
            <h2 className="text-[16.5px] font-bold text-slate-900">
              <span className="mr-2 font-mono text-sm font-semibold text-slate-400">02.</span>
              許可するとどうなる？／拒否するとどうなる？
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-4.5">
                <div className="inline-flex items-center gap-1.5 text-[13px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  許可（Allow）にした場合
                </div>
                <p className="mt-2 text-[13.5px] leading-[1.8] text-slate-700">
                  <RichGlossaryText text={guide.whatHappensIfAllowed} />
                </p>
              </div>
              <div className="rounded-lg border border-red-200/80 bg-red-50/35 p-4.5">
                <div className="inline-flex items-center gap-1.5 text-[13px] font-bold text-red-800">
                  <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  拒否（Disallow）にした場合
                </div>
                <p className="mt-2 text-[13.5px] leading-[1.8] text-slate-700">
                  <RichGlossaryText text={guide.whatHappensIfBlocked} />
                </p>
              </div>
            </div>
          </section>

          {/* 03. What AI / Bot Looks For (or key points for training tokens) */}
          <section className="p-6 sm:p-7 space-y-3.5">
            <h2 className="text-[16.5px] font-bold text-slate-900">
              <span className="mr-2 font-mono text-sm font-semibold text-slate-400">03.</span>
              {definition.role === 'ai-training'
                ? 'サイト側で気をつけたいポイント'
                : 'このボット・AIがサイトに求めていること'}
            </h2>
            <ul className="space-y-2.5 text-[14px] leading-[1.8] text-slate-700">
              {guide.whatAiAndBotLooksFor.map((point, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="mt-1 font-mono text-xs font-semibold tabular-nums text-[#1D4ED8] shrink-0">
                    {idx + 1}.
                  </span>
                  <span>
                    <RichGlossaryText text={point} />
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* 04. Vibe Coding Pitfall */}
          <section className="p-6 sm:p-7 space-y-3">
            <h2 className="text-[16.5px] font-bold text-slate-900">
              <span className="mr-2 font-mono text-sm font-semibold text-slate-400">04.</span>
              バイブコーディング・個人開発でよくあるつまずき
            </h2>
            <div className="flex items-start gap-3 rounded-lg border border-amber-200/90 bg-amber-50/55 px-4.5 py-4 text-[13.5px] leading-[1.85] text-amber-950">
              <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-700" aria-hidden="true" />
              <p>
                <RichGlossaryText text={guide.vibeCodingPitfall} />
              </p>
            </div>
          </section>

          {/* 05. Recommended Action by Site Type */}
          <section className="p-6 sm:p-7 space-y-4">
            <h2 className="text-[16.5px] font-bold text-slate-900">
              <span className="mr-2 font-mono text-sm font-semibold text-slate-400">05.</span>
              結論：自分のサイトはどう設定すべき？
            </h2>
            <div className="divide-y divide-slate-200/80 rounded-lg border border-slate-200/90 bg-[#FAFBFD]">
              {guide.recommendedBySiteType.map((item, idx) => (
                <div key={idx} className="p-4.5 space-y-1">
                  <div className="text-xs font-semibold text-slate-500">{item.siteType}</div>
                  <div className="text-[14.5px] font-bold text-slate-900">
                    {item.recommendation}
                  </div>
                  <p className="text-[13.5px] leading-[1.75] text-slate-600">
                    <RichGlossaryText text={item.reason} />
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 06. Related Confusions */}
          <section className="p-6 sm:p-7 space-y-3.5">
            <h2 className="text-[16.5px] font-bold text-slate-900">
              <span className="mr-2 font-mono text-sm font-semibold text-slate-400">06.</span>
              よく混同されるボットとの違い
            </h2>
            <div className="space-y-3">
              {guide.relatedConfusions.map((rel) => (
                <div
                  key={rel.targetSlug}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[14px] font-bold text-slate-900">
                      <span className="font-mono">{rel.targetUserAgent}</span>
                      <span className="ml-2 text-xs font-medium text-slate-500">
                        （{rel.targetName}）
                      </span>
                    </div>
                    <a
                      href={getBotGuideHref(rel.targetSlug)}
                      onClick={(e) => handleLinkClick(e, rel.targetSlug)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
                    >
                      {rel.targetUserAgent} の解説を読む
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                  <p className="text-[13.5px] leading-[1.75] text-slate-700">
                    <RichGlossaryText text={rel.difference} />
                  </p>
                </div>
              ))}
            </div>
          </section>
        </article>

        {/* Right 4 Columns: Quick Spec & Copyable robots.txt Control Panel */}
        <aside className="space-y-5 lg:col-span-4 lg:sticky lg:top-20">
          {/* Quick Spec Table */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <h2 className="text-[14px] font-bold text-slate-900">基本スペック</h2>
            <dl className="mt-3 divide-y divide-slate-100 text-[13px]">
              <div className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="text-slate-500 shrink-0">
                  <TermTooltip termId="user-agent">User-Agent</TermTooltip>
                </dt>
                <dd className="font-mono font-semibold text-slate-900 text-right break-all">
                  {definition.userAgent}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="text-slate-500 shrink-0">提供元</dt>
                <dd className="font-medium text-slate-900 text-right">{definition.provider}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="text-slate-500 shrink-0">役割区分</dt>
                <dd className="font-medium text-slate-900 text-right">{definition.roleLabel}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="text-slate-500 shrink-0">設定の目安</dt>
                <dd className={`font-semibold text-right ${policyTone}`}>
                  {guide.defaultPolicyLabel}
                </dd>
              </div>
            </dl>
          </div>

          {/* Copy-Paste robots.txt Snippet */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 space-y-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div>
              <h2 className="text-[14px] font-bold text-slate-900">
                <TermTooltip termId="robots-txt">robots.txt</TermTooltip> の設定
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                既存ファイルを編集するときは全文を入力してください。共通の除外と許可例外を読み込みます。
              </p>
            </div>

            <div
              role="group"
              aria-label="robots.txt 記述例切替"
              className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => setSnippetMode('allow')}
                className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
                  snippetMode === 'allow'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                許可する記述
              </button>
              <button
                type="button"
                onClick={() => setSnippetMode('disallow')}
                className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
                  snippetMode === 'disallow'
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                拒否する記述
              </button>
            </div>

            <label className="block text-xs font-semibold text-slate-700">既存の robots.txt（新規作成時は空欄）
              <textarea rows={3} value={source} onChange={e => setSource(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 p-2 font-mono text-xs" />
            </label>
            <p className="text-xs text-slate-600">{source.trim() ? '編集後のファイル全文です。元ファイルとの差分を確認してください。' : '新規ファイル用の例です。'}</p>
            <pre className="overflow-x-auto rounded-lg bg-slate-900 px-4 py-3.5 font-mono text-xs leading-[1.7] text-slate-100">
              {activeSnippet}
            </pre>

            <p className="text-[11.5px] leading-relaxed text-slate-500">
              {definition.userAgent === 'Perplexity-User'
                ? '※ 公式仕様上、Perplexity-User は原則として robots.txt を無視します。非公開ページは必ずログイン認証等で保護してください。'
                : definition.userAgent === 'ChatGPT-User'
                  ? '※ ユーザー操作の代行ボットのため、通常の巡回ボットと同様に robots.txt が適用されない場合があります。非公開ページは認証で保護してください。'
                  : '※ 専用指定がない場合は共通のルールが適用されます。変更の反映時期はボットと取得状況によって異なります。'}
            </p>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleCopySnippet}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span className="text-emerald-700">コピーしました</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    この記述をコピー
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenRobotsGenerator}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                13ボットまとめて robots.txt を作成
              </button>
            </div>
          </div>

          {/* Official Source Link */}
          {safeOfficialUrl && (
            <div className="rounded-xl border border-slate-200/90 bg-white p-5 space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="text-xs font-semibold text-slate-500">公式一次資料</div>
              <div className="text-[13px] font-semibold text-slate-900 leading-snug">
                {guide.officialDocTitle}
              </div>
              <a
                href={safeOfficialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 pt-0.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                公式ドキュメントを開く
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Prev / Next Bot Pagination */}
      <nav
        aria-label="前後のボット解説ページ"
        className="grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-5 sm:grid-cols-2"
      >
        <div>
          {prevBot && (
            <a
              href={getBotGuideHref(prevBot.guide.slug)}
              onClick={(e) => handleLinkClick(e, prevBot.guide.slug)}
              className="flex flex-col rounded-xl border border-slate-200/90 bg-white px-5 py-4 hover:border-slate-300 hover:bg-slate-50/70 transition-colors"
            >
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                前のボット解説
              </span>
              <span className="mt-1 font-mono text-sm font-bold text-slate-900">
                {prevBot.definition.userAgent}
                <span className="ml-2 font-sans text-xs font-normal text-slate-500">
                  {prevBot.definition.name}
                </span>
              </span>
            </a>
          )}
        </div>
        <div>
          {nextBot && (
            <a
              href={getBotGuideHref(nextBot.guide.slug)}
              onClick={(e) => handleLinkClick(e, nextBot.guide.slug)}
              className="flex flex-col items-end rounded-xl border border-slate-200/90 bg-white px-5 py-4 text-right hover:border-slate-300 hover:bg-slate-50/70 transition-colors"
            >
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                次のボット解説
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="mt-1 font-mono text-sm font-bold text-slate-900">
                {nextBot.definition.userAgent}
                <span className="ml-2 font-sans text-xs font-normal text-slate-500">
                  {nextBot.definition.name}
                </span>
              </span>
            </a>
          )}
        </div>
      </nav>
    </div>
  );
}
