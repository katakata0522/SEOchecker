import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  GitCompareArrows,
  Info,
  Link2,
  Printer,
  RefreshCw,
  Share2,
  XCircle,
} from 'lucide-react';
import {
  buildPlainSummary,
  compareReports,
  copyTextToClipboard,
  downloadTextFile,
  generateHandoffMemo,
  generateInspectionMarkdown,
} from '../shared/generators';
import type {
  BotAccessResult,
  BotAccessStatus,
  BotRole,
  CheckSeverity,
  InspectionReport,
  SeoCheckItem,
} from '../shared/types';
import { getBotGuideHref } from '../shared/botGuides';
import { safeExternalHref } from '../shared/urlSecurity';
import { SearchSocialPreview } from './SearchSocialPreview';
import { SeoRationaleSection } from './SeoRationaleSection';
import { RichGlossaryText, TermTooltip } from './TermTooltip';

interface InspectionReportViewProps {
  report: InspectionReport;
  previousReport?: InspectionReport | null;
  onOpenGeneratorForReport: (report: InspectionReport) => void;
  onReinspectUrl?: (url: string) => void;
  onOpenManualModeForUrl?: (url: string) => void;
  onOpenBotGuide?: (userAgent: string) => void;
}

const BOT_ROLE_ORDER: {
  role: BotRole;
  shortTitle: string;
  title: string;
  subtitle: string;
}[] = [
  {
    role: 'search',
    shortTitle: '従来の検索',
    title: '従来検索クローラー',
    subtitle: 'Google・Bingの通常の検索結果に表示するためのボット',
  },
  {
    role: 'ai-search',
    shortTitle: 'AI検索・引用',
    title: 'AI検索・引用ボット',
    subtitle: 'ChatGPT検索やPerplexityの回答に出典リンクを載せるボット',
  },
  {
    role: 'ai-user',
    shortTitle: 'チャットURL参照',
    title: 'ユーザー操作時取得ボット',
    subtitle: '人がチャットでURLを貼って要約を頼んだ時に読み取るボット',
  },
  {
    role: 'ai-training',
    shortTitle: 'AIの学習利用',
    title: 'AI学習・生成AI利用ボット',
    subtitle: 'AIモデルの学習データとして利用するかどうかを制御する対象',
  },
];

function StatusLabel({ status }: { status: CheckSeverity }) {
  if (status === 'pass') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        OK
      </span>
    );
  }
  if (status === 'warn') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-amber-700 whitespace-nowrap">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        確認推奨
      </span>
    );
  }
  if (status === 'fail') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-red-700 whitespace-nowrap">
        <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        要対応
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-600 whitespace-nowrap">
      <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
      情報
    </span>
  );
}

function BotStatusLabel({ status }: { status: BotAccessStatus }) {
  if (status === 'blocked') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-red-700 whitespace-nowrap">
        <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        拒否
      </span>
    );
  }
  if (status === 'allowed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        許可
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-600 whitespace-nowrap">
      <CheckCircle2 className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      許可（記載なし）
    </span>
  );
}

function MetricMeter({
  value,
  total,
  tone,
}: {
  value: number;
  total: number;
  tone: 'emerald' | 'amber' | 'red' | 'blue';
}) {
  const pct = total > 0 ? Math.min(100, Math.max(0, Math.round((value / total) * 100))) : 0;
  const barColor =
    tone === 'emerald'
      ? 'bg-emerald-600'
      : tone === 'red'
        ? 'bg-red-600'
        : tone === 'amber'
          ? 'bg-amber-500'
          : 'bg-[#1D4ED8]';
  return (
    <div
      className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
      aria-hidden="true"
    >
      <div
        className={`h-full rounded-full ${barColor}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function BotRow({
  bot,
  onOpenBotGuide,
}: {
  bot: BotAccessResult;
  onOpenBotGuide?: (userAgent: string) => void;
}) {
  const isBlockedAiSearch = bot.role === 'ai-search' && bot.status === 'blocked';
  const guideHref = getBotGuideHref(bot.userAgent);

  const handleOpenGuide = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!onOpenBotGuide || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onOpenBotGuide(bot.userAgent);
  };

  return (
    <div
      className={`grid grid-cols-1 gap-2 px-5 py-4 transition-colors sm:px-6 md:grid-cols-12 md:items-center md:gap-4 ${
        isBlockedAiSearch ? 'bg-red-50/40 hover:bg-red-50/60' : 'hover:bg-slate-50/70'
      }`}
    >
      <div className="flex items-start justify-between gap-3 md:col-span-4 md:block">
        <div className="min-w-0">
          <div className="text-[14px] font-semibold text-slate-900">{bot.name}</div>
          <div className="mt-0.5 font-mono text-xs text-slate-500">
            {bot.userAgent} · {bot.provider}
          </div>
        </div>
        <div className="shrink-0 md:hidden">
          <BotStatusLabel status={bot.status} />
        </div>
      </div>
      <div className="hidden text-[13px] text-slate-600 md:col-span-2 md:block">
        {bot.roleLabel}
      </div>
      <div className="hidden md:col-span-2 md:block">
        <BotStatusLabel status={bot.status} />
      </div>
      <div className="space-y-1 text-[13px] leading-[1.65] text-slate-700 md:col-span-4">
        <div>{bot.note}</div>
        <a
          href={guideHref}
          onClick={handleOpenGuide}
          aria-label={`${bot.userAgent}（${bot.name}）の詳しい解説を見る`}
          className="print-hidden inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
        >
          このボットの解説を読む
          <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

const SEO_PLAIN_HINTS: Record<string, string> = {
  https: '通信の暗号化（URLが https:// か）',
  indexability: '検索結果への掲載を拒否していないか',
  title: '検索結果やブラウザタブに出るページ名',
  h1: 'ページのいちばん大きな主題タイトル',
  'no-js-text': 'AIボットが最初に読めるメイン本文の量',
  description: '検索結果の下に出る短い紹介文',
  canonical: '重複ページがあるときの代表URL指定',
  'lang-viewport': '日本語指定とスマホ画面幅への対応',
  ogp: 'LINE・X・Slack共有時の画像と説明文',
  'structured-data': '著者や更新日を機械へ伝える名札',
};

function SeoCheckRow({
  item,
  showPriorityMeta,
  onJumpToRationale,
}: {
  item: SeoCheckItem;
  showPriorityMeta: boolean;
  onJumpToRationale: (id: string) => void;
}) {
  const plainHint = SEO_PLAIN_HINTS[item.id];
  const accentClasses =
    item.status === 'fail'
      ? 'bg-red-50/35 hover:bg-red-50/50'
      : item.status === 'warn'
        ? 'bg-amber-50/25 hover:bg-amber-50/40'
        : 'hover:bg-slate-50/50';

  return (
    <div
      className={`grid grid-cols-1 gap-2.5 px-6 py-4.5 transition-colors md:grid-cols-12 md:items-start md:gap-5 ${accentClasses}`}
    >
      <div className="md:col-span-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 w-[82px] shrink-0">
            <StatusLabel status={item.status} />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-semibold leading-snug text-slate-900">
              <RichGlossaryText text={item.label} />
            </div>
            {plainHint && (
              <div className="mt-0.5 text-xs text-slate-500">{plainHint}</div>
            )}
            {showPriorityMeta && (
              <div className="mt-0.5 text-[11.5px] font-medium text-slate-500">
                {item.priority === 'critical' ? '必須の基本項目' : '推奨・加点項目'}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="md:col-span-4 text-[13.5px] leading-[1.7] text-slate-800 break-words">
        <span className="text-xs font-medium text-slate-400 md:hidden">実測値：</span>
        {item.observed}
      </div>
      <div className="md:col-span-4 space-y-1.5 text-[13.5px] leading-[1.7] text-slate-600">
        <div>
          <RichGlossaryText text={item.guidance} />
        </div>
        <button
          type="button"
          onClick={() => onJumpToRationale(item.id)}
          aria-label={`${item.label}の診断の根拠を見る`}
          className="print-hidden inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          診断の根拠を見る
        </button>
      </div>
    </div>
  );
}

export function InspectionReportView({
  report,
  previousReport = null,
  onOpenGeneratorForReport,
  onReinspectUrl,
  onOpenManualModeForUrl,
  onOpenBotGuide,
}: InspectionReportViewProps) {
  const [seoFilter, setSeoFilter] = useState<'all' | 'critical' | 'issues'>('all');
  const [botRoleFilter, setBotRoleFilter] = useState<'all' | BotRole>('all');
  const [showRawRobots, setShowRawRobots] = useState(false);
  const [showHeadings, setShowHeadings] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [focusedRationaleId, setFocusedRationaleId] = useState<string | null>(null);
  const [focusRationaleTick, setFocusRationaleTick] = useState(0);

  const handleJumpToRationale = (checkId: string) => {
    setFocusedRationaleId(checkId);
    setFocusRationaleTick((n) => n + 1);
  };

  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [exportMenuOpen]);

  const safeHref = safeExternalHref(report.finalUrl);
  const htmlUnavailable = Boolean(report.htmlUnavailable || report.wafBlocked);
  const plainSummary = buildPlainSummary(report);

  const reportDiff = useMemo(
    () => (previousReport ? compareReports(previousReport, report) : null),
    [previousReport, report]
  );

  const criticalChecks = report.seoChecks.filter((c) => c.priority === 'critical');
  const recommendedChecks = report.seoChecks.filter((c) => c.priority === 'recommended');

  const filteredChecks =
    seoFilter === 'all'
      ? report.seoChecks
      : seoFilter === 'critical'
        ? criticalChecks
        : report.seoChecks.filter((c) => c.status === 'fail' || c.status === 'warn');

  const filteredBots =
    botRoleFilter === 'all'
      ? report.robots.bots
      : report.robots.bots.filter((b) => b.role === botRoleFilter);

  const flashCopied = (label: string) => {
    setCopiedLabel(label);
    setExportMenuOpen(false);
    window.setTimeout(() => {
      setCopiedLabel((curr) => (curr === label ? null : curr));
    }, 2400);
  };

  const handleCopyMarkdown = async () => {
    const md = generateInspectionMarkdown(report);
    if (await copyTextToClipboard(md)) flashCopied('Markdownをコピー済');
  };

  const handleCopyHandoffMemo = async () => {
    const memo = generateHandoffMemo(report);
    if (await copyTextToClipboard(memo)) flashCopied('依頼メモをコピー済');
  };

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?url=${encodeURIComponent(
      report.finalUrl
    )}`;
    if (await copyTextToClipboard(shareUrl)) flashCopied('診断リンクをコピー済');
  };

  const handleDownloadMarkdown = () => {
    const md = generateInspectionMarkdown(report);
    const hostSlug = report.origin.replace(/^https?:\/\//, '').replace(/[^a-z0-9.-]/gi, '_');
    downloadTextFile(
      `crawllens-report-${hostSlug}.md`,
      md,
      'text/markdown;charset=utf-8'
    );
    setExportMenuOpen(false);
  };

  const summaryToneClasses =
    plainSummary.tone === 'ok'
      ? 'border-emerald-200/90 bg-emerald-50/75 text-emerald-950'
      : plainSummary.tone === 'fail'
        ? 'border-red-200/90 bg-red-50/75 text-red-950'
        : plainSummary.tone === 'warn'
          ? 'border-amber-200/90 bg-amber-50/75 text-amber-950'
          : 'border-slate-200 bg-slate-50 text-slate-900';

  const summaryIconColor =
    plainSummary.tone === 'ok'
      ? 'text-emerald-700'
      : plainSummary.tone === 'fail'
        ? 'text-red-700'
        : plainSummary.tone === 'warn'
          ? 'text-amber-700'
          : 'text-slate-600';

  const totalSeoIssues = report.seoSummary.fail + report.seoSummary.warn;
  const criticalFailCount = criticalChecks.filter((c) => c.status === 'fail').length;
  const criticalWarnCount = criticalChecks.filter((c) => c.status === 'warn').length;
  const criticalBreakdownLabel =
    criticalFailCount === 0 && criticalWarnCount === 0
      ? '大きな問題なし'
      : [
          criticalFailCount > 0 ? `要対応 ${criticalFailCount}件` : null,
          criticalWarnCount > 0 ? `確認推奨 ${criticalWarnCount}件` : null,
        ]
          .filter(Boolean)
          .join(' · ');

  const mainChars = report.rawText.mainContentCharCount ?? report.rawText.visibleCharCount;

  // Categorize actionable issues so managed-CMS / non-engineer users immediately know what they can edit
  const cmsEditableIds = new Set(['title', 'h1', 'description', 'ogp']);
  const cmsEditableIssues = htmlUnavailable
    ? []
    : report.seoChecks
        .filter((c) => cmsEditableIds.has(c.id) && (c.status === 'fail' || c.status === 'warn'))
        .map((c) =>
          c.id === 'title'
            ? 'ページタイトル'
            : c.id === 'h1'
              ? 'H1見出し'
              : c.id === 'description'
                ? '紹介文'
                : 'SNS画像(OGP)'
        );
  const infraIssues: string[] = [];
  if (report.robots.summary.hasAccidentalAiSearchBlock) infraIssues.push('robots.txt設定');
  if (!htmlUnavailable && report.rawText.suspectedClientOnlySpa) infraIssues.push('JSなし本文表示');
  if (
    !htmlUnavailable &&
    report.seoChecks.some((c) => c.id === 'canonical' && c.status === 'warn')
  ) {
    infraIssues.push('canonical設定');
  }

  const roleCards = [
    {
      role: 'search' as BotRole,
      title: '従来の検索',
      hint: 'Google・Bingの通常検索',
      stat: `${report.robots.summary.searchAllowed} / ${report.robots.summary.searchTotal} 許可`,
      tone:
        report.robots.summary.searchAllowed < report.robots.summary.searchTotal
          ? 'text-red-700'
          : 'text-emerald-700',
    },
    {
      role: 'ai-search' as BotRole,
      title: 'AI検索・引用',
      hint: 'ChatGPT検索等の出典表示',
      stat: `${report.robots.summary.aiSearchAllowed} / ${report.robots.summary.aiSearchTotal} 許可`,
      tone: report.robots.summary.hasAccidentalAiSearchBlock
        ? 'text-red-700'
        : 'text-emerald-700',
    },
    {
      role: 'ai-user' as BotRole,
      title: 'チャットURL参照',
      hint: '利用者がURLを貼った時',
      stat: `${report.robots.summary.aiUserAllowed} / ${report.robots.summary.aiUserTotal} 許可`,
      tone: 'text-slate-900',
    },
    {
      role: 'ai-training' as BotRole,
      title: 'AIの学習利用',
      hint: 'モデル学習への利用制御',
      stat: `${report.robots.summary.aiTrainingBlocked} / ${report.robots.summary.aiTrainingTotal} 拒否`,
      tone: 'text-slate-900',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Executive Summary Card: Calm Header (2 Actions) + Clear Verdict + Airy 4-KPI Strip */}
      <section className="rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="p-6 sm:p-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-col gap-1 text-xs text-slate-500">
                <span
                  className={
                    report.isDemo
                      ? 'font-semibold text-amber-700'
                      : report.isManual
                        ? 'font-semibold text-slate-800'
                        : 'font-semibold text-[#1D4ED8]'
                  }
                >
                  {report.isDemo
                    ? report.demoLabel ?? 'サンプル結果'
                    : report.isManual
                      ? 'コード貼り付け検証レポート（オフライン解析）'
                      : '実測診断レポート'}
                </span>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-xs tabular-nums text-slate-500">
                  {!report.isManual && (
                    <>
                      <span>HTTP {report.httpStatus}</span>
                      <span aria-hidden="true">·</span>
                      <span>応答 {report.responseTimeMs}ms</span>
                      {report.redirectCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>リダイレクト {report.redirectCount}回</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>{new Date(report.inspectedAt).toLocaleString('ja-JP')}</span>
                </div>
              </div>

              <h1 className="line-clamp-2 text-xl font-bold leading-snug text-slate-900 sm:text-[22px]">
                {report.meta.title || report.finalUrl}
              </h1>

              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-slate-500">
                <span className="truncate font-mono max-w-full">{report.finalUrl}</span>
                {!report.isDemo && !report.isManual && (
                  <div className="print-hidden inline-flex items-center gap-3.5 shrink-0">
                    {safeHref && (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                      >
                        サイトを開く
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                    {onReinspectUrl && (
                      <button
                        type="button"
                        onClick={() => onReinspectUrl(report.finalUrl)}
                        className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        再診断
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Decluttered 2-Button Action Area: 1 Primary + 1 Share/Export Menu */}
            <div className="print-hidden flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenGeneratorForReport(report)}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Code2 className="h-4 w-4" aria-hidden="true" />
                このサイト用に修正コード生成
              </button>

              <div ref={exportMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((v) => !v)}
                  aria-expanded={exportMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copiedLabel ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      <span className="text-emerald-700">{copiedLabel}</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      共有・出力
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    </>
                  )}
                </button>

                {exportMenuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 z-20 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg sm:left-auto sm:right-0"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleCopyHandoffMemo}
                      className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-slate-50"
                    >
                      <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
                      <div>
                        <div className="text-[13px] font-semibold text-slate-900">
                          依頼メモをコピー
                        </div>
                        <div className="text-xs text-slate-500">
                          制作会社や社内チャットへ貼れる要約文
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleCopyMarkdown}
                      className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-slate-50"
                    >
                      <Copy className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                      <div>
                        <div className="text-[13px] font-semibold text-slate-900">
                          詳細レポートをコピー（Markdown）
                        </div>
                        <div className="text-xs text-slate-500">
                          全13ボット・全チェック項目の一覧表
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleDownloadMarkdown}
                      className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-slate-50"
                    >
                      <Download className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                      <div>
                        <div className="text-[13px] font-semibold text-slate-900">
                          Markdownファイル（.md）を保存
                        </div>
                        <div className="text-xs text-slate-500">
                          資料や記録用としてパソコンにダウンロード
                        </div>
                      </div>
                    </button>

                    {!report.isDemo && !report.isManual && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleCopyShareLink}
                        className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-slate-50"
                      >
                        <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                        <div>
                          <div className="text-[13px] font-semibold text-slate-900">
                            このURLの診断リンクをコピー
                          </div>
                          <div className="text-xs text-slate-500">
                            開くだけで同じURLを自動診断できるリンク
                          </div>
                        </div>
                      </button>
                    )}

                    <div className="my-1 border-t border-slate-100" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setExportMenuOpen(false);
                        window.setTimeout(() => window.print(), 80);
                      }}
                      className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-slate-50"
                    >
                      <Printer className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                      <div>
                        <div className="text-[13px] font-semibold text-slate-900">
                          印刷 / PDFとして保存
                        </div>
                        <div className="text-xs text-slate-500">
                          レポート本体だけを提出・共有用に整形出力
                        </div>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Spacious, Warm 1-Line Conclusion Banner */}
          <div
            className={`mt-6 flex items-start gap-3 rounded-xl border px-5 py-4 ${summaryToneClasses}`}
          >
            {plainSummary.tone === 'ok' ? (
              <CheckCircle2 className={`mt-0.5 h-5 w-5 shrink-0 ${summaryIconColor}`} aria-hidden="true" />
            ) : plainSummary.tone === 'fail' ? (
              <XCircle className={`mt-0.5 h-5 w-5 shrink-0 ${summaryIconColor}`} aria-hidden="true" />
            ) : plainSummary.tone === 'warn' ? (
              <AlertTriangle className={`mt-0.5 h-5 w-5 shrink-0 ${summaryIconColor}`} aria-hidden="true" />
            ) : (
              <Info className={`mt-0.5 h-5 w-5 shrink-0 ${summaryIconColor}`} aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-[15.5px] font-bold leading-snug">{plainSummary.headline}</div>
              <p className="mt-1 text-[13.5px] leading-[1.75] opacity-90">
                <RichGlossaryText text={plainSummary.detail} />
              </p>
              {(cmsEditableIssues.length > 0 || infraIssues.length > 0) &&
                (plainSummary.tone === 'fail' || plainSummary.tone === 'warn') && (
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-90">
                    {cmsEditableIssues.length > 0 && (
                      <span>
                        <strong className="font-semibold">管理画面で直しやすい項目：</strong>
                        {cmsEditableIssues.join('・')}
                      </span>
                    )}
                    {infraIssues.length > 0 && (
                      <span>
                        <strong className="font-semibold">制作会社・サーバー側向け：</strong>
                        {infraIssues.join('・')}
                        <span className="ml-1 opacity-75">（Shopify・Wix・STUDIO等は編集不可なら無視OK）</span>
                      </span>
                    )}
                  </div>
                )}
              {(plainSummary.tone === 'fail' || plainSummary.tone === 'warn') && (
                <div className="print-hidden mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                  <button
                    type="button"
                    onClick={handleCopyHandoffMemo}
                    className="inline-flex items-center gap-1.5 font-semibold underline decoration-current/40 underline-offset-2 hover:opacity-80"
                  >
                    <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                    制作会社・担当者へ渡す「依頼メモ」をコピー
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Previous-Scan Diff Strip (shown automatically when re-inspecting a URL from history) */}
          {reportDiff && (
            <div className="mt-3.5 rounded-xl border border-slate-200/90 bg-slate-50/75 px-5 py-3.5 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                  <GitCompareArrows className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                  前回の診断（{new Date(reportDiff.previousInspectedAt).toLocaleString('ja-JP')}）との差分
                </span>
                {!reportDiff.hasChanges && (
                  <span className="text-slate-500">判定項目・ボット設定に変化はありません</span>
                )}
              </div>

              {reportDiff.hasChanges && (
                <div className="mt-2.5 space-y-1.5 leading-[1.7]">
                  {reportDiff.improvedSeo.length > 0 && (
                    <div className="text-emerald-800">
                      <strong className="font-semibold">改善（{reportDiff.improvedSeo.length}件）：</strong>
                      {reportDiff.improvedSeo.map((item) => item.label).join('、')}
                    </div>
                  )}
                  {reportDiff.regressedSeo.length > 0 && (
                    <div className="text-red-800">
                      <strong className="font-semibold">悪化・要確認増加（{reportDiff.regressedSeo.length}件）：</strong>
                      {reportDiff.regressedSeo.map((item) => item.label).join('、')}
                    </div>
                  )}
                  {reportDiff.botChanges.length > 0 && (
                    <div className="text-slate-700">
                      <strong className="font-semibold">ボット設定の変化：</strong>
                      <span className="font-mono text-xs">
                        {reportDiff.botChanges
                          .map(
                            (b) =>
                              `${b.userAgent}（${b.from === 'blocked' ? '拒否' : '許可'}→${
                                b.to === 'blocked' ? '拒否' : '許可'
                              }）`
                          )
                          .join(' / ')}
                      </span>
                    </div>
                  )}
                  {(reportDiff.llmsChange || reportDiff.jsonLdDelta !== 0) && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
                      {reportDiff.llmsChange && (
                        <span>
                          llms.txt：
                          <strong>
                            {reportDiff.llmsChange === 'added' ? '未設置 → 設置済' : '設置済 → 未設置'}
                          </strong>
                        </span>
                      )}
                      {reportDiff.jsonLdDelta !== 0 && (
                        <span>
                          有効JSON-LD：
                          <strong className="font-mono">
                            {reportDiff.jsonLdDelta > 0
                              ? `+${reportDiff.jsonLdDelta}件`
                              : `${reportDiff.jsonLdDelta}件`}
                          </strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Airy 4-Column KPI Strip */}
          <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 border-t border-slate-200/80 pt-6 lg:grid-cols-4 lg:gap-x-0 lg:divide-x lg:divide-slate-100">
            <div className="min-w-0 lg:pr-5">
              <dt className="text-[12.5px] font-medium text-slate-600 sm:text-[13px]">
                必須の基本チェック
              </dt>
              {htmlUnavailable ? (
                <>
                  <dd className="mt-2 font-mono text-xl font-bold text-slate-500">未計測</dd>
                  <p className="mt-1.5 text-xs text-slate-500">HTML取得制限のためスキップ</p>
                </>
              ) : (
                <>
                  <dd className="mt-1.5 flex items-baseline gap-1.5 font-mono text-[26px] font-bold leading-none tabular-nums text-slate-900">
                    <span
                      className={
                        criticalFailCount > 0
                          ? 'text-red-700'
                          : criticalWarnCount > 0
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }
                    >
                      {report.seoSummary.criticalPass}
                    </span>
                    <span className="text-sm font-normal text-slate-400">
                      / {report.seoSummary.criticalTotal}
                    </span>
                  </dd>
                  <MetricMeter
                    value={report.seoSummary.criticalPass}
                    total={report.seoSummary.criticalTotal}
                    tone={
                      criticalFailCount > 0 ? 'red' : criticalWarnCount > 0 ? 'amber' : 'emerald'
                    }
                  />
                  <p className="mt-2 text-xs text-slate-500">{criticalBreakdownLabel}</p>
                </>
              )}
            </div>

            <div className="min-w-0 lg:px-6">
              <dt className="text-[12.5px] font-medium text-slate-600 sm:text-[13px]">
                AI検索・引用ボット許可
              </dt>
              <dd className="mt-1.5 flex items-baseline gap-1.5 font-mono text-[26px] font-bold leading-none tabular-nums text-slate-900">
                <span
                  className={
                    report.robots.summary.hasAccidentalAiSearchBlock
                      ? 'text-red-700'
                      : 'text-emerald-700'
                  }
                >
                  {report.robots.summary.aiSearchAllowed}
                </span>
                <span className="text-sm font-normal text-slate-400">
                  / {report.robots.summary.aiSearchTotal}
                </span>
              </dd>
              <MetricMeter
                value={report.robots.summary.aiSearchAllowed}
                total={report.robots.summary.aiSearchTotal}
                tone={report.robots.summary.hasAccidentalAiSearchBlock ? 'red' : 'emerald'}
              />
              <p className="mt-2 text-xs text-slate-500">
                学習ボット拒否 {report.robots.summary.aiTrainingBlocked}/{report.robots.summary.aiTrainingTotal}種
              </p>
            </div>

            <div className="min-w-0 lg:px-6">
              <dt className="text-[12.5px] font-medium text-slate-600 sm:text-[13px]">
                推奨・加点チェック
              </dt>
              {htmlUnavailable ? (
                <>
                  <dd className="mt-2 font-mono text-xl font-bold text-slate-500">未計測</dd>
                  <p className="mt-1.5 text-xs text-slate-500">HTML取得制限のためスキップ</p>
                </>
              ) : (
                <>
                  <dd className="mt-1.5 flex items-baseline gap-1.5 font-mono text-[26px] font-bold leading-none tabular-nums text-slate-900">
                    <span>{report.seoSummary.recommendedPass}</span>
                    <span className="text-sm font-normal text-slate-400">
                      / {report.seoSummary.recommendedTotal}
                    </span>
                  </dd>
                  <MetricMeter
                    value={report.seoSummary.recommendedPass}
                    total={report.seoSummary.recommendedTotal}
                    tone={report.seoSummary.recommendedHints === 0 ? 'emerald' : 'blue'}
                  />
                  <p className="mt-2 truncate text-xs text-slate-500">
                    構造化データ {report.jsonLd.validCount}件
                  </p>
                </>
              )}
            </div>

            <div className="min-w-0 lg:pl-6">
              <dt className="text-[12.5px] font-medium text-slate-600 sm:text-[13px]">
                初期HTMLのメイン本文
              </dt>
              {htmlUnavailable ? (
                <>
                  <dd className="mt-2 font-mono text-xl font-bold text-slate-500">未計測</dd>
                  <p className="mt-1.5 text-xs text-slate-500">HTML取得制限のためスキップ</p>
                </>
              ) : (
                <>
                  <dd className="mt-1.5 flex items-baseline gap-1.5 font-mono text-[26px] font-bold leading-none tabular-nums text-slate-900">
                    <span
                      className={
                        report.rawText.suspectedClientOnlySpa ? 'text-red-700' : 'text-slate-900'
                      }
                    >
                      {mainChars.toLocaleString('ja-JP')}
                    </span>
                    <span className="text-sm font-normal text-slate-400">文字</span>
                  </dd>
                  <MetricMeter
                    value={report.rawText.suspectedClientOnlySpa ? 1 : mainChars >= 120 ? 10 : 5}
                    total={10}
                    tone={
                      report.rawText.suspectedClientOnlySpa
                        ? 'red'
                        : mainChars >= 120
                          ? 'emerald'
                          : 'amber'
                    }
                  />
                  <p className="mt-2 text-xs text-slate-500">
                    ページ全体 {report.rawText.visibleCharCount.toLocaleString('ja-JP')}文字 · 比率 {report.rawText.textToHtmlRatio}%
                  </p>
                </>
              )}
            </div>
          </dl>
        </div>

        {/* Clean In-Report Quick Jump Bar */}
        <nav
          aria-label="レポート内セクション移動"
          className="print-hidden flex items-center gap-6 overflow-x-auto rounded-b-xl border-t border-slate-200/80 bg-slate-50/75 px-6 py-3 text-[13px]"
        >
          {!htmlUnavailable && (
            <a
              href="#section-preview"
              className="font-medium text-slate-600 hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
            >
              見え方プレビュー
            </a>
          )}
          <a
            href="#section-robots"
            className="font-medium text-slate-600 hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
          >
            1. ボット設定（{report.robots.bots.length}）
          </a>
          <a
            href="#section-seo"
            className="font-medium text-slate-600 hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
          >
            2. SEO・HTML構造
            {!htmlUnavailable && totalSeoIssues > 0 && (
              <span className="ml-1 font-mono text-xs text-amber-700">
                （要対応 {report.seoSummary.fail} / 推奨 {report.seoSummary.warn}）
              </span>
            )}
          </a>
          {!htmlUnavailable && report.seoChecks.length > 0 && (
            <a
              href="#section-rationale"
              className="font-medium text-slate-600 hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
            >
              診断の根拠
            </a>
          )}
          <a
            href="#section-raw-text"
            className="font-medium text-slate-600 hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
          >
            3. JSなし本文
          </a>
          <a
            href="#section-structured"
            className="font-medium text-slate-600 hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
          >
            4. 構造化データ・llms.txt
          </a>
          <span className="ml-auto hidden text-xs text-slate-400 xl:inline whitespace-nowrap shrink-0">
            ※ 点線の用語にカーソルを合わせると解説を表示
          </span>
        </nav>
      </section>

      {/* Visual Proof Anchor: Google Search Snippet & SNS Share Card Preview */}
      <SearchSocialPreview report={report} />

      {/* Section 1: AI & Search Crawler Access Matrix (robots.txt - 13 Official Bots) */}
      <section
        id="section-robots"
        className="scroll-mt-20 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-[17px] font-bold text-slate-900">
              1. 検索・AIボット別のアクセス可否（
              <TermTooltip termId="robots-txt">robots.txt</TermTooltip>）
            </h2>
            <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">
              主要{report.robots.bots.length}種のボットを「役割ごと」に4分類し、このページを読み取れる設定か確認しています。下のカードをクリックすると役割で絞り込めます。
            </p>
          </div>

          {botRoleFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setBotRoleFilter('all')}
              className="self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap lg:self-auto shrink-0"
            >
              すべて表示に戻す（{report.robots.bots.length}種）
            </button>
          )}
        </div>

        {/* Human-Friendly Clickable 4-Role Overview Strip */}
        <div className="grid grid-cols-2 divide-x divide-y divide-slate-200/80 border-b border-slate-200/80 lg:grid-cols-4 lg:divide-y-0">
          {roleCards.map((card) => {
            const active = botRoleFilter === card.role;
            return (
              <button
                key={card.role}
                type="button"
                onClick={() =>
                  setBotRoleFilter((curr) => (curr === card.role ? 'all' : card.role))
                }
                aria-pressed={active}
                className={`px-5 py-4 text-left transition-colors ${
                  active ? 'bg-[#EFF6FF]' : 'bg-slate-50/40 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[13px] font-semibold ${
                      active ? 'text-[#1D4ED8]' : 'text-slate-700'
                    }`}
                  >
                    {card.title}
                  </span>
                  {active && (
                    <span className="text-[11px] font-semibold text-[#1D4ED8]">絞込中</span>
                  )}
                </div>
                <div className={`mt-1.5 font-mono text-base font-bold tabular-nums ${card.tone}`}>
                  {card.stat}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{card.hint}</div>
              </button>
            );
          })}
        </div>

        {report.robots.summary.hasAccidentalAiSearchBlock && (
          <div className="border-b border-amber-200 bg-amber-50/80 px-6 py-4 text-[13.5px] leading-[1.75] text-amber-950">
            <strong className="font-semibold">AI検索・引用ボットが拒否されています：</strong>
            ChatGPT検索（OAI-SearchBot）やPerplexityBotなど、検索結果に出典リンクを載せるためのボットがブロック対象です。「AI学習だけ拒否して、AI検索は許可する」構成にしたい場合は、修正コード生成から専用テンプレートを作成できます。
          </div>
        )}

        {!report.robots.found && (
          <div className="border-b border-slate-200/80 bg-slate-50 px-6 py-3.5 text-[13.5px] leading-relaxed text-slate-600">
            <RichGlossaryText
              text={
                report.robots.error ??
                `robots.txt（${report.robots.url}）は設置されていません。robots.txtがない場合、すべての検索ボット・AIボットに対して既定で巡回許可となります。`
              }
            />
          </div>
        )}

        {/* Desktop Column Header */}
        <div className="hidden border-b border-slate-200/80 bg-slate-50/70 px-6 py-3 text-xs font-semibold text-slate-500 md:grid md:grid-cols-12 md:gap-4">
          <div className="md:col-span-4">
            ボット名 / <TermTooltip termId="user-agent">User-Agent</TermTooltip>
          </div>
          <div className="md:col-span-2">役割</div>
          <div className="md:col-span-2">判定</div>
          <div className="md:col-span-4">判定の根拠</div>
        </div>

        {/* Responsive Card-on-Mobile / Table-on-Desktop Bot List */}
        <div className="divide-y divide-slate-100">
          {botRoleFilter === 'all'
            ? BOT_ROLE_ORDER.map((group) => {
                const botsInGroup = report.robots.bots.filter(
                  (b) => b.role === group.role
                );
                if (botsInGroup.length === 0) return null;
                return (
                  <Fragment key={group.role}>
                    <div className="bg-slate-50/85 px-5 py-2.5 text-[12.5px] font-semibold text-slate-700 sm:px-6">
                      <span>{group.title}</span>
                      <span className="mt-0.5 block font-normal text-slate-500 sm:mt-0 sm:ml-2 sm:inline">
                        — {group.subtitle}
                      </span>
                    </div>
                    {botsInGroup.map((bot) => (
                      <BotRow
                        key={bot.userAgent}
                        bot={bot}
                        onOpenBotGuide={onOpenBotGuide}
                      />
                    ))}
                  </Fragment>
                );
              })
            : filteredBots.map((bot) => (
                <BotRow
                  key={bot.userAgent}
                  bot={bot}
                  onOpenBotGuide={onOpenBotGuide}
                />
              ))}
        </div>

        {report.robots.found && (
          <div className={`border-t border-slate-200/80 px-6 py-3.5 ${showRawRobots ? '' : 'print-hidden'}`}>
            <button
              type="button"
              onClick={() => setShowRawRobots((v) => !v)}
              aria-expanded={showRawRobots}
              className="print-hidden inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-600 hover:text-slate-900"
            >
              {showRawRobots ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
              取得した robots.txt の原文を{showRawRobots ? '閉じる' : '確認する'}
            </button>
            {showRawRobots && (
              <pre className="mt-3 max-h-64 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-[12.5px] leading-[1.7] text-slate-800">
                {report.robots.rawSnippet}
              </pre>
            )}
          </div>
        )}
      </section>

      {/* Section 2: Core SEO Technical Checklist (Split into Critical 5 vs Recommended 5) */}
      <section
        id="section-seo"
        className="scroll-mt-20 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[17px] font-bold text-slate-900">
              2. 基礎SEO・HTML構造チェック（必須5項目 ＋ 推奨5項目）
            </h2>
            <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">
              まず押さえたい「必須の基本項目」と、整えると親切な「推奨項目」に分けています。確認が必要な項目は淡い背景色で強調されます。
            </p>
          </div>

          {!htmlUnavailable && (
            <div
              role="group"
              aria-label="SEO項目フィルタ"
              className="print-hidden flex flex-wrap sm:flex-nowrap items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto shrink-0"
            >
              <button
                type="button"
                onClick={() => setSeoFilter('all')}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  seoFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                全項目 ({report.seoChecks.length})
              </button>
              <button
                type="button"
                onClick={() => setSeoFilter('critical')}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  seoFilter === 'critical'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                必須のみ ({criticalChecks.length})
              </button>
              <button
                type="button"
                onClick={() => setSeoFilter('issues')}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  seoFilter === 'issues'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                要確認のみ ({totalSeoIssues})
              </button>
            </div>
          )}
        </div>

        {htmlUnavailable ? (
          <div className="px-6 py-6 space-y-3.5 text-[13.5px] leading-[1.75] text-slate-600">
            <p className="font-semibold text-slate-900">
              対象ページのHTML本体を取得できなかったため、HTML構造チェックは未計測としました。
            </p>
            <p>
              {report.htmlUnavailableReason ??
                report.wafNotice ??
                'WAFのチャレンジ画面やエラーページを誤ってSEO減点として採点しないよう、HTML解析をスキップしています。'}
            </p>
            {!report.isManual && onOpenManualModeForUrl && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onOpenManualModeForUrl(report.finalUrl)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                >
                  HTML・robots.txtを貼り付けて検証する
                  <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                </button>
              </div>
            )}
            {!report.isManual && (
              <div className="pt-3 border-t border-slate-100 text-[13px] text-slate-600">
                サイトマップ（ドメイン単位で確認）：
                <strong className="font-mono tabular-nums text-slate-900">
                  {report.sitemap.found
                    ? `検出済（URL ${report.sitemap.urlEntryCount.toLocaleString('ja-JP')}件）`
                    : '未検出'}
                </strong>
              </div>
            )}
          </div>
        ) : filteredChecks.length === 0 ? (
          <div className="px-6 py-7 text-[14px] font-medium text-emerald-700">
            該当する要確認項目はありません。すべての基礎SEO技術チェック項目（{report.seoSummary.total}項目）をクリアしています。
          </div>
        ) : (
          <div>
            {/* Clean Desktop Column Header */}
            <div className="hidden border-b border-slate-200/80 bg-slate-50/70 px-6 py-2.5 text-xs font-semibold text-slate-500 md:grid md:grid-cols-12 md:gap-5">
              <div className="md:col-span-4">判定 / チェック項目</div>
              <div className="md:col-span-4">いまの設定値</div>
              <div className="md:col-span-4">見直しのヒント</div>
            </div>

            {seoFilter === 'all' ? (
              <div>
                <div className="border-b border-slate-100 bg-slate-50/85 px-6 py-2.5 text-[12.5px] font-semibold text-slate-700">
                  必須の基本チェック（{report.seoSummary.criticalPass} / {report.seoSummary.criticalTotal} クリア）
                  <span className="ml-2 font-normal text-slate-500">
                    — 検索・AIクローラーがページを正しく認識するための土台
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {criticalChecks.map((item) => (
                    <SeoCheckRow
                      key={item.id}
                      item={item}
                      showPriorityMeta={false}
                      onJumpToRationale={handleJumpToRationale}
                    />
                  ))}
                </div>

                <div className="border-y border-slate-100 bg-slate-50/85 px-6 py-2.5 text-[12.5px] font-semibold text-slate-700">
                  推奨・加点チェック（{report.seoSummary.recommendedPass} / {report.seoSummary.recommendedTotal} クリア）
                  <span className="ml-2 font-normal text-slate-500">
                    — 必須ではありませんが、整えると共有表示や構造理解が向上
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {recommendedChecks.map((item) => (
                    <SeoCheckRow
                      key={item.id}
                      item={item}
                      showPriorityMeta={false}
                      onJumpToRationale={handleJumpToRationale}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredChecks.map((item) => (
                  <SeoCheckRow
                    key={item.id}
                    item={item}
                    showPriorityMeta={seoFilter === 'issues'}
                    onJumpToRationale={handleJumpToRationale}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Headings & Image Alt Supplemental Bar (shown only when HTML was fetched) */}
        {!htmlUnavailable && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/50 px-6 py-3.5 text-[13px] text-slate-600">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                <span>
                  <TermTooltip termId="alt">画像alt属性</TermTooltip>：
                  <strong className="font-mono tabular-nums text-slate-900">
                    {report.meta.imageWithAlt} / {report.meta.imageTotal}
                  </strong>
                  {report.meta.imageMissingAlt > 0 && (
                    <span className="ml-1.5 text-amber-700">
                      （未設定 {report.meta.imageMissingAlt}件）
                    </span>
                  )}
                </span>
                <span aria-hidden="true" className="text-slate-300">|</span>
                <span>
                  <TermTooltip termId="sitemap">サイトマップ</TermTooltip>：
                  <strong className="font-mono tabular-nums text-slate-900">
                    {report.sitemap.found
                      ? `検出済（URL ${report.sitemap.urlEntryCount.toLocaleString('ja-JP')}件）`
                      : '未検出'}
                  </strong>
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowHeadings((v) => !v)}
                aria-expanded={showHeadings}
                className="print-hidden inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
              >
                {showHeadings ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
                見出しツリー（{report.meta.headings.length}件）
              </button>
            </div>

            {showHeadings && (
              <div className="border-t border-slate-100 bg-slate-50/75 px-6 py-4">
                {report.meta.headings.length === 0 ? (
                  <p className="text-[13px] text-slate-500">H1〜H3見出しは検出されませんでした。</p>
                ) : (
                  <ul className="space-y-2 text-[13px]">
                    {report.meta.headings.map((h, i) => (
                      <li
                        key={`${h.level}-${i}`}
                        style={{ paddingLeft: `${(h.level - 1) * 18}px` }}
                        className="flex items-baseline gap-2.5"
                      >
                        <span className="font-mono text-xs font-semibold text-slate-400">
                          H{h.level}
                        </span>
                        <span className="text-slate-800">{h.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Dedicated Section: SEO Rationale with Official Google Documentation & Quality Guidelines Citations */}
      <SeoRationaleSection
        report={report}
        focusedCheckId={focusedRationaleId}
        focusRequestTick={focusRationaleTick}
      />

      {/* Section 3 & 4: Two-Column Technical Inspection (No-JS Text + JSON-LD & llms.txt) */}
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-2 lg:items-stretch">
        {/* No-JS Raw Text Preview */}
        <section
          id="section-raw-text"
          className="scroll-mt-20 flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          <div className="border-b border-slate-200/80 px-6 py-5">
            <h2 className="text-[17px] font-bold text-slate-900">
              3. AIボットから見た本文イメージ（JSなし）
            </h2>
            <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">
              多くのAI検索ボットはJavaScriptを動かさずに最初のHTMLだけを読み取ります。ここに本文が出ていれば安心です。
            </p>
          </div>

          {htmlUnavailable ? (
            <div className="flex-1 p-6 text-[13.5px] leading-[1.75] text-slate-600">
              HTML本文が取得できなかったため、JavaScriptなしテキストの抽出はスキップしました。
            </div>
          ) : (
            <div className="flex flex-1 flex-col space-y-5 p-6">
              <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 pb-4">
                <div className="pr-3">
                  <div className="text-xs text-slate-500">初期本文文字数</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
                    {report.rawText.visibleCharCount.toLocaleString('ja-JP')}
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-xs text-slate-500">HTML容量</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
                    {(report.rawText.htmlByteLength / 1024).toFixed(1)} KB
                  </div>
                </div>
                <div className="pl-3">
                  <div className="text-xs text-slate-500">テキスト比率</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
                    {report.rawText.textToHtmlRatio}%
                  </div>
                </div>
              </div>

              {report.rawText.suspectedClientOnlySpa && report.rawText.spaReason && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] leading-[1.75] text-red-800">
                  <strong className="font-semibold">
                    JavaScript依存（<TermTooltip termId="spa">SPA</TermTooltip>）の可能性：
                  </strong>
                  <RichGlossaryText text={report.rawText.spaReason} />
                </div>
              )}

              <div className="flex flex-1 flex-col">
                <div className="mb-2 text-xs font-semibold text-slate-600">
                  初期HTMLから抽出された文章の抜粋（先頭900文字）
                </div>
                <pre className="min-h-[190px] max-h-72 flex-1 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50/80 p-4 font-sans text-[13px] leading-[1.8] text-slate-700">
                  {report.rawText.excerpt || '（初期HTML内に読み取り可能なテキストが見つかりませんでした）'}
                </pre>
              </div>
            </div>
          )}
        </section>

        {/* JSON-LD + llms.txt */}
        <section
          id="section-structured"
          className="scroll-mt-20 flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          <div className="border-b border-slate-200/80 px-6 py-5">
            <h2 className="text-[17px] font-bold text-slate-900">
              4. 構造化データ（<TermTooltip termId="json-ld">JSON-LD</TermTooltip>）と{' '}
              <TermTooltip termId="llms-txt">llms.txt</TermTooltip>
            </h2>
            <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">
              著者や更新日をロボットへ正確に伝える構造化データと、AI向け案内ファイル（任意規格）の有無です。
            </p>
          </div>

          <div className="flex-1 divide-y divide-slate-100">
            {/* JSON-LD block */}
            <div className="p-6 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-slate-900">
                  <FileCode2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>
                    <TermTooltip termId="schema-org">Schema.org</TermTooltip>{' '}
                    <TermTooltip termId="json-ld">JSON-LD</TermTooltip>
                  </span>
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-600">
                  {htmlUnavailable ? '未計測' : `${report.jsonLd.validCount} / ${report.jsonLd.count} 件有効`}
                </span>
              </div>

              {htmlUnavailable ? (
                <p className="text-[13.5px] leading-[1.75] text-slate-600">
                  HTML本文が取得できなかったため、JSON-LDの検査はスキップしました。
                </p>
              ) : report.jsonLd.items.length === 0 ? (
                <p className="text-[13.5px] leading-[1.75] text-slate-600">
                  <RichGlossaryText text="このページでは JSON-LD が検出されませんでした。Organization / Article / FAQPage などを設置すると、著者・更新日・よくある質問をロボットへ明確に伝えられます。" />
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 border-t border-slate-100">
                  {report.jsonLd.items.map((item) => (
                    <li key={item.index} className="py-3 text-[13px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-900">
                          #{item.index} · {item.types.join(', ') || '型指定なし'}
                        </span>
                        <span
                          className={
                            item.valid
                              ? 'font-semibold text-emerald-700'
                              : 'font-semibold text-red-700'
                          }
                        >
                          {item.valid ? '構文OK' : 'JSONエラー'}
                        </span>
                      </div>
                      {item.valid ? (
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span>タイトル/名称: {item.hasHeadlineOrName ? '有' : '無'}</span>
                          <span>著者/運営元: {item.hasAuthor ? '有' : '無'}</span>
                          <span>公開日: {item.hasDatePublished ? '有' : '無'}</span>
                          <span>更新日: {item.hasDateModified ? '有' : '無'}</span>
                        </div>
                      ) : (
                        <p className="mt-1 text-red-700">{item.error}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* llms.txt block (always checked independently per domain) */}
            <div className="p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[14.5px] font-semibold text-slate-900">
                  <TermTooltip termId="llms-txt">llms.txt</TermTooltip>（任意の新興規格）
                </span>
                <span
                  className={`text-[13px] font-semibold ${
                    report.llmsTxt.found ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {report.llmsTxt.found ? '設置済' : '未設置'}
                </span>
              </div>

              <p className="text-[13.5px] leading-[1.75] text-slate-600">
                <RichGlossaryText text={report.llmsTxt.note} />
              </p>

              {!report.llmsTxt.found && (
                <p className="rounded-lg border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 text-[12.5px] leading-[1.7] text-slate-600">
                  llms.txt は提案段階の任意仕様です。未設置であっても、Google検索やAI検索の評価に直接不利になるものではありません。
                </p>
              )}

              {report.llmsTxt.found && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                    <span>見出し: {report.llmsTxt.title ?? 'なし'}</span>
                    <span>リンク数: {report.llmsTxt.linkCount}件</span>
                    <span>llms-full.txt: {report.llmsTxt.fullTxtFound ? '有' : '無'}</span>
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 font-mono text-xs leading-[1.7] text-slate-700">
                    {report.llmsTxt.rawSnippet}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Concise Scope Note */}
      <p className="text-xs leading-relaxed text-slate-500">
        ※ 公開されているHTML・robots.txt・llms.txt・sitemap.xml の技術設定のみをその場で解析しています（検索順位やAI引用を保証するものではありません）。
      </p>
    </div>
  );
}
