import { assetLabels, llmsLabel, sitemapLabel } from '../shared/assetStatus';
import { historicalNote, isCurrentReport, reportTargetLabel } from '../shared/reportVersion';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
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
  ExternalLink,
  FileCode2,
  FileDown,
  GitCompareArrows,
  Info,
  RefreshCw,
  Share2,
  X,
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
  GeneratorTabId,
  InspectionReport,
  SeoCheckItem,
} from '../shared/types';
import { getBotGuideHref } from '../shared/botGuides';
import { buildPdfDocumentTitle } from '../shared/reportShare';
import { botPolicyNote, formatBotCount, redirectCrawlIssue, robotsEvidenceNote } from '../shared/robotsParser';
import {
  buildPriorityActions,
  buildThresholdMetrics,
  splitAndSortSeoChecks,
} from '../shared/reportVisuals';
import { safeExternalHref } from '../shared/urlSecurity';
import {
  CircularGaugeKpi,
  PsiStatusShape,
  ThresholdRangeBar,
} from './PsiVisualWidgets';
import { SearchSocialPreview } from './SearchSocialPreview';
import { SeoRationaleInlinePanel } from './SeoRationaleSection';
import { ShareReportModal } from './ShareReportModal';
import { RichGlossaryText, TermTooltip } from './TermTooltip';

interface InspectionReportViewProps {
  report: InspectionReport;
  previousReport?: InspectionReport | null;
  isSharedSnapshot?: boolean;
  onOpenGeneratorForReport: (report: InspectionReport, preferredTab?: GeneratorTabId) => void;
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
        <PsiStatusShape status="pass" size={10} />
        OK
      </span>
    );
  }
  if (status === 'warn') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-amber-700 whitespace-nowrap">
        <PsiStatusShape status="warn" size={10} />
        確認推奨
      </span>
    );
  }
  if (status === 'fail') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-red-700 whitespace-nowrap">
        <PsiStatusShape status="fail" size={11} />
        要対応
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-600 whitespace-nowrap">
      <PsiStatusShape status="info" size={10} />
      情報
    </span>
  );
}

function BotStatusLabel({ status }: { status: BotAccessStatus }) {
  if (status === 'blocked') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-red-700 whitespace-nowrap">
        <PsiStatusShape status="fail" size={11} />
        拒否
      </span>
    );
  }
  if (status === 'allowed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700 whitespace-nowrap">
        <PsiStatusShape status="pass" size={10} />
        許可
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-600 whitespace-nowrap">
      <PsiStatusShape status="info" size={10} />
      {status === 'unknown' ? '判定不能' : '許可（記載なし）'}
    </span>
  );
}

function BotRow({
  bot,
  onOpenBotGuide,
}: {
  bot: BotAccessResult;
  onOpenBotGuide?: (userAgent: string) => void;
}) {
  const isBlockedSearch = (bot.role === 'search' || bot.role === 'ai-search') && bot.status === 'blocked';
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
      className={`print-avoid-break grid grid-cols-1 gap-2 px-5 py-4 transition-colors sm:px-6 md:grid-cols-12 md:items-center md:gap-4 print:py-2 ${
        isBlockedSearch ? 'bg-red-50/40 hover:bg-red-50/60' : 'hover:bg-slate-50/70'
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
        <p className="text-xs leading-relaxed text-slate-600">{botPolicyNote(bot.userAgent)}</p>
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
  'no-js-text': '初期HTMLから抽出した本文量',
  description: '検索結果の下に出る短い紹介文',
  canonical: '重複ページがあるときの代表URL指定',
  'lang-viewport': '文書の言語と端末幅の指定',
  ogp: 'LINE・X・Slack共有時の画像と説明文',
  'structured-data': '著者や更新日を機械へ伝える名札',
};

function SeoCheckLabel({ item }: { item: SeoCheckItem }) {
  if (item.id === 'lang-viewport') {
    return (
      <>
        <TermTooltip termId="html-lang">言語宣言</TermTooltip>（lang）とモバイル対応
        <span className="whitespace-nowrap">
          （<TermTooltip termId="viewport">viewport</TermTooltip>）
        </span>
      </>
    );
  }
  return <RichGlossaryText text={item.label} />;
}

function SeoCheckRow({
  item,
  viewMode,
  showPriorityMeta,
  isRationaleOpen,
  onToggleRationale,
}: {
  item: SeoCheckItem;
  viewMode: 'simple' | 'detailed';
  showPriorityMeta: boolean;
  isRationaleOpen: boolean;
  onToggleRationale: (id: string) => void;
}) {
  const plainHint = SEO_PLAIN_HINTS[item.id];
  const panelId = `seo-rationale-panel-${item.id}`;
  const accentClasses =
    item.status === 'fail'
      ? 'bg-red-50/35 hover:bg-red-50/50'
      : item.status === 'warn'
        ? 'bg-amber-50/25 hover:bg-amber-50/40'
        : 'hover:bg-slate-50/50';

  const detailedRowBody = (
    <>
      <div className="md:col-span-4 print:col-span-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 w-[82px] shrink-0 print:w-[68px]">
            <StatusLabel status={item.status} />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-semibold leading-snug text-slate-900">
              <SeoCheckLabel item={item} />
            </div>
            {plainHint && (
              <div className="mt-0.5 text-xs text-slate-500">{plainHint}</div>
            )}
            {showPriorityMeta && (
              <div className="mt-0.5 text-[11.5px] font-medium text-slate-500">
                {item.priority === 'critical' ? '基本項目' : '補助項目'}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="md:col-span-4 print:col-span-4 text-[13.5px] leading-[1.7] text-slate-800 break-words">
        <span className="text-xs font-medium text-slate-400 md:hidden print:hidden">実測値：</span>
        <RichGlossaryText text={item.observed} />
      </div>
      <div className="md:col-span-4 print:col-span-4 space-y-1.5 text-[13.5px] leading-[1.7] text-slate-600">
        <div>
          <RichGlossaryText text={item.guidance} />
        </div>
        <button
          type="button"
          onClick={() => onToggleRationale(item.id)}
          aria-expanded={isRationaleOpen}
          aria-controls={panelId}
          aria-label={`${item.label}の診断の根拠を${isRationaleOpen ? '閉じる' : '見る'}`}
          className="print-hidden inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {isRationaleOpen ? '診断の根拠を閉じる' : '診断の根拠を見る'}
          {isRationaleOpen ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
        </button>
      </div>
    </>
  );

  if (viewMode === 'simple') {
    return (
      <div className="print-avoid-break">
        <div
          className={`print-hidden flex flex-col gap-2 px-5 py-3.5 transition-colors sm:px-6 md:flex-row md:items-center md:justify-between md:gap-4 ${accentClasses}`}
        >
          <div className="flex min-w-0 flex-1 items-start gap-3 md:items-center">
            <div className="mt-0.5 w-[80px] shrink-0 md:mt-0">
              <StatusLabel status={item.status} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span className="text-[14px] font-semibold leading-snug text-slate-900">
                  <SeoCheckLabel item={item} />
                </span>
                {showPriorityMeta && (
                  <span className="text-[11px] font-medium text-slate-500">
                    {item.priority === 'critical' ? '基本' : '補助'}
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[12.5px] leading-snug text-slate-600 break-words">
                <RichGlossaryText text={item.observed} />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleRationale(item.id)}
            aria-expanded={isRationaleOpen}
            aria-controls={panelId}
            aria-label={`${item.label}の詳細と診断の根拠を${isRationaleOpen ? '閉じる' : '開く'}`}
            className="print-hidden self-start md:self-center inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {isRationaleOpen ? '詳細を閉じる' : '見直しヒント・根拠'}
            {isRationaleOpen ? (
              <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Pure-CSS detailed print layout so Ctrl+P / PDF pagination never shifts height mid-print */}
        <div
          className={`hidden print:grid print:grid-cols-12 print:items-start print:gap-4 px-6 py-4 print:py-2.5 ${accentClasses}`}
        >
          {detailedRowBody}
        </div>

        {isRationaleOpen && (
          <div className="print-hidden">
            <div className="border-t border-slate-200/70 bg-white px-5 py-3 text-[13px] leading-[1.7] text-slate-700 sm:px-6">
              {plainHint && (
                <div className="text-xs text-slate-500">チェック内容：{plainHint}</div>
              )}
              <div className="mt-1">
                <span className="font-semibold text-slate-900">見直しのヒント：</span>
                <RichGlossaryText text={item.guidance} />
              </div>
            </div>
            <SeoRationaleInlinePanel check={item} panelId={panelId} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="print-avoid-break">
      <div
        className={`grid grid-cols-1 gap-2.5 px-5 py-4.5 transition-colors sm:px-6 md:grid-cols-12 md:items-start md:gap-5 print:grid-cols-12 print:items-start print:gap-4 print:py-2.5 ${accentClasses}`}
      >
        {detailedRowBody}
      </div>

      {isRationaleOpen && <SeoRationaleInlinePanel check={item} panelId={panelId} />}
    </div>
  );
}

export function InspectionReportView({
  report,
  previousReport = null,
  isSharedSnapshot = false,
  onOpenGeneratorForReport,
  onReinspectUrl,
  onOpenManualModeForUrl,
  onOpenBotGuide,
}: InspectionReportViewProps) {
  const [seoFilter, setSeoFilter] = useState<'all' | 'critical' | 'issues'>('all');
  const [seoViewMode, setSeoViewMode] = useState<'simple' | 'detailed'>('simple');
  const [showPassedChecks, setShowPassedChecks] = useState(false);
  const [botRoleFilter, setBotRoleFilter] = useState<'all' | BotRole>('all');
  const [showRawRobots, setShowRawRobots] = useState(false);
  const [showHeadings, setShowHeadings] = useState(false);
  const [showRedirectChain, setShowRedirectChain] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [isPrintMode, setIsPrintMode] = useState(false);
  const [printTipVisible, setPrintTipVisible] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [expandedRationaleIds, setExpandedRationaleIds] = useState<string[]>([]);

  const originalTitleRef = useRef<string | null>(null);
  const printRestoreTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setShowPassedChecks(false);
    setExpandedRationaleIds([]);
    setPrintTipVisible(false);
  }, [report.finalUrl, report.inspectedAt]);

  const restoreAfterPrint = useCallback(() => {
    if (printRestoreTimerRef.current !== null) {
      window.clearTimeout(printRestoreTimerRef.current);
      printRestoreTimerRef.current = null;
    }
    setIsPrintMode(false);
    if (originalTitleRef.current !== null) {
      document.title = originalTitleRef.current;
      originalTitleRef.current = null;
    }
  }, []);

  // Automatically expand full report & apply clean PDF filename on Ctrl+P / Cmd+P and print preview
  useEffect(() => {
    const enterPrintMode = () => {
      if (printRestoreTimerRef.current !== null) {
        window.clearTimeout(printRestoreTimerRef.current);
        printRestoreTimerRef.current = null;
      }
      if (originalTitleRef.current === null) {
        originalTitleRef.current = document.title;
      }
      document.title = buildPdfDocumentTitle(report);
      try {
        flushSync(() => setIsPrintMode(true));
      } catch {
        setIsPrintMode(true);
      }
    };
    const onAfterPrint = () => {
      restoreAfterPrint();
    };
    window.addEventListener('beforeprint', enterPrintMode);
    window.addEventListener('afterprint', onAfterPrint);

    const mediaQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia('print') : null;
    const onMediaChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        enterPrintMode();
      } else {
        restoreAfterPrint();
      }
    };
    if (mediaQuery && typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', onMediaChange);
    }

    return () => {
      window.removeEventListener('beforeprint', enterPrintMode);
      window.removeEventListener('afterprint', onAfterPrint);
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', onMediaChange);
      }
      restoreAfterPrint();
    };
  }, [report, restoreAfterPrint]);

  const handleDownloadPdf = useCallback(() => {
    if (printRestoreTimerRef.current !== null) {
      window.clearTimeout(printRestoreTimerRef.current);
      printRestoreTimerRef.current = null;
    }
    if (originalTitleRef.current === null) {
      originalTitleRef.current = document.title;
    }
    document.title = buildPdfDocumentTitle(report);
    setIsPrintMode(true);
    setPrintTipVisible(true);

    // Wait two frames so React commits detailed view, expanded passed checks, and print header
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        try {
          window.print();
        } finally {
          // Fallback cleanup for browsers where afterprint does not fire (skipped if print media stays active)
          printRestoreTimerRef.current = window.setTimeout(() => {
            const stillPrinting =
              typeof window.matchMedia === 'function' && window.matchMedia('print').matches;
            if (!stillPrinting) {
              restoreAfterPrint();
            }
          }, 450);
        }
      });
    });
  }, [report, restoreAfterPrint]);

  const toggleRationale = (checkId: string) => {
    setExpandedRationaleIds((prev) =>
      prev.includes(checkId) ? prev.filter((id) => id !== checkId) : [...prev, checkId]
    );
  };

  const safeHref = safeExternalHref(report.finalUrl);
  const htmlUnavailable = Boolean(report.htmlUnavailable || report.wafBlocked);
  const plainSummary = buildPlainSummary(report);
  const priorityActions = useMemo(() => buildPriorityActions(report), [report]);
  const thresholdMetrics = useMemo(() => buildThresholdMetrics(report), [report]);
  const mainTextThreshold = thresholdMetrics.find((m) => m.id === 'main-text');

  const reportDiff = useMemo(
    () => (previousReport ? compareReports(previousReport, report) : null),
    [previousReport, report]
  );

  const effectiveSeoFilter = isPrintMode ? 'all' : seoFilter;
  const effectiveSeoViewMode = isPrintMode ? 'detailed' : seoViewMode;
  const effectiveShowPassedChecks = isPrintMode || showPassedChecks;
  const effectiveBotRoleFilter = isPrintMode ? 'all' : botRoleFilter;

  const criticalChecks = report.seoChecks.filter((c) => c.priority === 'critical');

  const filteredChecks =
    effectiveSeoFilter === 'all'
      ? report.seoChecks
      : effectiveSeoFilter === 'critical'
        ? criticalChecks
        : report.seoChecks.filter((c) => c.status === 'fail' || c.status === 'warn');

  const { issues: activeSeoIssues, passed: passedSeoChecks } = useMemo(
    () => splitAndSortSeoChecks(filteredChecks),
    [filteredChecks]
  );

  const allVisibleRationalesOpen =
    filteredChecks.length > 0 &&
    filteredChecks.every((item) => expandedRationaleIds.includes(item.id));

  const handleToggleAllVisibleRationales = () => {
    const visibleIds = filteredChecks.map((item) => item.id);
    if (allVisibleRationalesOpen) {
      setExpandedRationaleIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      if (passedSeoChecks.length > 0) setShowPassedChecks(true);
      setExpandedRationaleIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const filteredBots =
    effectiveBotRoleFilter === 'all'
      ? report.robots.bots
      : report.robots.bots.filter((b) => b.role === effectiveBotRoleFilter);

  const flashCopied = (label: string) => {
    setCopiedLabel(label);
    window.setTimeout(() => {
      setCopiedLabel((curr) => (curr === label ? null : curr));
    }, 2400);
  };

  const handleCopyMarkdown = async (): Promise<boolean> => {
    const md = generateInspectionMarkdown(report);
    const ok = await copyTextToClipboard(md);
    if (ok) flashCopied('Markdownをコピー済');
    return ok;
  };

  const handleCopyHandoffMemo = async (): Promise<boolean> => {
    const memo = generateHandoffMemo(report);
    const ok = await copyTextToClipboard(memo);
    if (ok) flashCopied('依頼メモをコピー済');
    return ok;
  };

  const handleDownloadMarkdown = () => {
    const md = generateInspectionMarkdown(report);
    const hostSlug = report.origin.replace(/^https?:\/\//, '').replace(/[^a-z0-9.-]/gi, '_');
    downloadTextFile(
      `crawllens-report-${hostSlug}.md`,
      md,
      'text/markdown;charset=utf-8'
    );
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
  const routeIssue = redirectCrawlIssue(report.redirectChain);
  const infraIssues: string[] = [];
  if (routeIssue) infraIssues.push(routeIssue.headline);
  const { searchAllowed, searchTotal, aiSearchAllowed, aiSearchTotal, aiTrainingBlocked, aiTrainingTotal } = report.robots.summary;
  const searchBlocked = searchAllowed !== null && searchAllowed < searchTotal;
  if (searchBlocked || report.robots.summary.hasAccidentalAiSearchBlock) infraIssues.push('robots.txt の巡回設定');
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
      stat: formatBotCount(searchAllowed, searchTotal, ' 許可指定'),
      tone: searchBlocked ? 'text-red-700' : 'text-emerald-700',
    },
    {
      role: 'ai-search' as BotRole,
      title: 'AI検索・引用',
      hint: 'ChatGPT検索等の出典表示',
      stat: formatBotCount(aiSearchAllowed, aiSearchTotal, ' 許可指定'),
      tone: report.robots.summary.hasAccidentalAiSearchBlock
        ? 'text-red-700'
        : 'text-emerald-700',
    },
    {
      role: 'ai-user' as BotRole,
      title: 'チャットURL参照',
      hint: '利用者がURLを貼った時',
      stat: formatBotCount(report.robots.summary.aiUserAllowed, report.robots.summary.aiUserTotal, ' 許可指定'),
      tone: 'text-slate-900',
    },
    {
      role: 'ai-training' as BotRole,
      title: 'AIの学習利用',
      hint: '学習・データ収集の指定',
      stat: formatBotCount(aiTrainingBlocked, aiTrainingTotal, ' 拒否指定'),
      tone: 'text-slate-900',
    },
  ];

  if (!isCurrentReport(report)) {
    return (
      <section className="space-y-4 rounded-xl border border-amber-300 bg-white p-6">
        <h2 className="text-lg font-bold">以前の診断記録</h2>
        <p>{historicalNote}</p>
        <p className="break-all text-sm">{reportTargetLabel(report)} · {new Date(report.inspectedAt).toLocaleString('ja-JP')}</p>
        <details className="text-sm">
          <summary>当時の観測値を表示</summary>
          <ul className="mt-2 space-y-1">{report.seoChecks.map(item => <li key={item.id}>{item.label}　{item.observed}</li>)}</ul>
        </details>
        <button type="button" className="rounded-lg bg-blue-700 px-4 py-2 text-white"
          onClick={() => report.isManual ? onOpenManualModeForUrl?.(report.finalUrl) : onReinspectUrl?.(report.finalUrl)}>
          {report.isManual ? 'コードを貼り付けて再診断' : '現在の基準で再診断'}
        </button>
      </section>
    );
  }

  return (
    <div className="inspection-report space-y-8 print-compact-space">
      {/* Formal Print / PDF Cover Header (Visible only in @media print) */}
      <div className="report-masthead print-only print-avoid-break border-y border-slate-300 px-1 py-4">
        <div className="flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
          <div>
            <div className="text-[11px] font-bold tracking-wider text-[#1D4ED8]">
              CrawlLens — SEO・AI検索クローラー技術診断レポート
            </div>
            <div className="report-title mt-1 text-slate-900">
              {report.meta.title || reportTargetLabel(report)}
            </div>
          </div>
          <div className="shrink-0 text-right font-mono text-[11px] text-slate-600 tabular-nums">
            <div>診断日時: {new Date(report.inspectedAt).toLocaleString('ja-JP')}</div>
            <div>
              {report.isManual
                ? '貼り付けたコードをサーバーで解析'
                : report.isDemo
                  ? report.demoLabel ?? 'サンプル診断データ'
                  : `HTTP ${report.httpStatus} · 応答 ${report.responseTimeMs}ms`}
            </div>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2 text-[11px] text-slate-600">
          <div className="font-mono break-all">
            <span className="font-sans font-semibold text-slate-700">診断対象URL：</span>
            {reportTargetLabel(report)}
            {report.redirectCount > 0 && <div>入力URL：{report.inputUrl}</div>}
          </div>
        </div>
      </div>

      {/* Shared Snapshot Notice Banner (shown when opened via #share=... link) */}
      {isSharedSnapshot && (
        <div className="print-hidden flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50/80 px-5 py-3.5 text-[13px] text-blue-950 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Share2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
            <div className="leading-relaxed">
              <strong className="font-semibold">共有された診断結果スナップショットを表示しています</strong>
              <span className="ml-1.5 text-xs text-blue-800/90">
                （診断日時：{new Date(report.inspectedAt).toLocaleString('ja-JP')}）
              </span>
              {report.sharedImageOmitted && <p className="mt-1 text-xs">共有リンクでは埋め込み画像を省略しています。画像の診断結果は下の表で確認できます。</p>}
            </div>
          </div>
          {!report.isDemo && !report.isManual && onReinspectUrl && (
            <button
              type="button"
              onClick={() => onReinspectUrl(report.inputUrl || report.finalUrl)}
              className="inline-flex min-h-[34px] items-center gap-1.5 self-start rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50 whitespace-nowrap shrink-0 sm:self-auto"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              最新状態で再診断する
            </button>
          )}
        </div>
      )}

      {/* Gentle PDF Save Tip Banner (shown briefly after clicking PDF保存) */}
      {printTipVisible && (
        <div
          role="status"
          aria-live="polite"
          className="print-hidden flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-700 shadow-xs"
        >
          <div className="flex items-start gap-2">
            <FileDown className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
            <span>
              印刷ダイアログが開いたら、送信先を<strong className="font-semibold text-slate-900">「PDFに保存」</strong>に選び、詳細設定の<strong className="font-semibold text-slate-900">「背景のグラフィック」</strong>をオンにすると色付きのまま綺麗に保存できます。
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPrintTipVisible(false)}
            aria-label="PDF保存のヒントを閉じる"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Report header, verdict and measurements */}
      <section className="rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="p-6 sm:p-7">
          <div className="print-hidden flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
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
                      ? '貼り付けたコードの診断結果'
                      : '実測診断レポート'}
                </span>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-xs tabular-nums text-slate-500">
                  {!report.isManual && (
                    <>
                      <span>
                        <TermTooltip termId="http-status">HTTP {report.httpStatus}</TermTooltip>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>応答 {report.responseTimeMs}ms</span>
                      {report.redirectCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          {report.redirectChain && report.redirectChain.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => setShowRedirectChain((v) => !v)}
                              aria-expanded={showRedirectChain}
                              className="inline-flex items-center gap-0.5 font-sans font-medium text-[#1D4ED8] hover:underline"
                            >
                              リダイレクト {report.redirectCount}回（経路を{showRedirectChain ? '閉じる' : '見る'}）
                            </button>
                          ) : (
                            <span>
                              <TermTooltip termId="redirect">リダイレクト</TermTooltip> {report.redirectCount}回
                            </span>
                          )}
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>{new Date(report.inspectedAt).toLocaleString('ja-JP')}</span>
                </div>
                {showRedirectChain && report.redirectChain && report.redirectChain.length > 1 && (
                  <ol className="mt-2 space-y-1 rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 font-mono text-[11.5px] text-slate-700">
                    {report.redirectChain.map((hop, idx) => (
                      <li key={`${hop.url}-${idx}`} className="flex items-baseline gap-2 break-all">
                        <span className="shrink-0 font-semibold text-slate-500">
                          {idx + 1}. [{hop.status}]
                        </span>
                        <span>{hop.url}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <h1 className="report-title break-words text-slate-900">
                {report.meta.title || reportTargetLabel(report)}
              </h1>

              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-slate-500">
                <span className="truncate print:whitespace-normal print:break-all font-mono max-w-full">
                  {reportTargetLabel(report)}
                </span>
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
                        onClick={() => onReinspectUrl(report.inputUrl || report.finalUrl)}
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

            {/* Clean 3-Button Action Area: PDF Save + Share Modal + Fix Code CTA */}
            <div className="print-hidden flex flex-col items-start gap-2 lg:items-end shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 sm:px-3.5"
                >
                  <FileDown className="h-4 w-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                  PDF保存
                </button>

                <button
                  type="button"
                  onClick={() => setShareModalOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 sm:px-3.5"
                >
                  <Share2 className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                  共有
                </button>

                <button
                  type="button"
                  onClick={() => onOpenGeneratorForReport(report)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 sm:px-4"
                >
                  <Code2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  修正コード生成
                </button>
              </div>

              {copiedLabel && (
                <div
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {copiedLabel}
                </div>
              )}
            </div>
          </div>

          {/* Spacious, Warm 1-Line Conclusion Banner */}
          <div
            className={`report-verdict print-avoid-break mt-6 print:mt-0 flex items-start gap-3 rounded-lg border px-5 py-4 ${summaryToneClasses}`}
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
              <h2 className="verdict-title">{plainSummary.headline}</h2>
              <p className="mt-1 text-[13.5px] leading-[1.75] opacity-90">
                <RichGlossaryText text={plainSummary.detail} />
              </p>
              {(cmsEditableIssues.length > 0 || infraIssues.length > 0) &&
                (plainSummary.tone === 'fail' || plainSummary.tone === 'warn') && (
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-90">
                    {cmsEditableIssues.length > 0 && (
                      <span>
                        <strong className="font-semibold">管理画面で直しやすい項目：</strong>
                        <RichGlossaryText text={cmsEditableIssues.join('・')} />
                      </span>
                    )}
                    {infraIssues.length > 0 && (
                      <span>
                        <strong className="font-semibold">制作会社・サーバー側向け：</strong>
                        <RichGlossaryText text={infraIssues.join('・')} />
                        <span className="ml-1">（CMSで編集できない場合は管理者にご確認ください）</span>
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
                  <span className="text-slate-500">比較できた項目に変化はありません</span>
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
                            {reportDiff.llmsChange === 'added' ? '確認先に見つからず → 検出' : '検出 → 確認先に見つからず'}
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

          {/* Each search category has its own gauge so a restriction stays visible in print. */}
          <div className="print-avoid-break mt-6 border-t border-slate-200/80 pt-5">
            <div className="report-metrics grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
              <CircularGaugeKpi
                label="従来検索ボット"
                primaryText={searchAllowed === null ? '判定不能' : `${searchAllowed}/${searchTotal}`}
                subLabel="robots.txt 上の許可"
                ratio={searchTotal ? (searchAllowed ?? 0) / searchTotal : 0}
                tone={searchAllowed === null ? 'slate' : searchBlocked ? 'red' : 'emerald'}
                unavailable={searchAllowed === null}
                targetAnchor="#section-robots"
              />
              <CircularGaugeKpi
                label="AI検索・引用ボット"
                primaryText={aiSearchAllowed === null ? '判定不能' : `${aiSearchAllowed}/${aiSearchTotal}`}
                subLabel={`学習・データ利用の拒否指定：${formatBotCount(aiTrainingBlocked, aiTrainingTotal, '種')}`}
                ratio={aiSearchTotal ? (aiSearchAllowed ?? 0) / aiSearchTotal : 0}
                tone={aiSearchAllowed === null ? 'slate' : report.robots.summary.hasAccidentalAiSearchBlock ? 'red' : 'emerald'}
                unavailable={aiSearchAllowed === null}
                targetAnchor="#section-robots"
              />

              <CircularGaugeKpi
                label="基本チェック"
                primaryText={
                  htmlUnavailable
                    ? '未計測'
                    : `${report.seoSummary.criticalPass}/${report.seoSummary.criticalTotal}`
                }
                subLabel={htmlUnavailable ? 'HTML取得制限' : criticalBreakdownLabel}
                ratio={
                  report.seoSummary.criticalTotal > 0
                    ? report.seoSummary.criticalPass / report.seoSummary.criticalTotal
                    : 0
                }
                tone={
                  htmlUnavailable
                    ? 'slate'
                    : criticalFailCount > 0
                      ? 'red'
                      : criticalWarnCount > 0
                        ? 'amber'
                        : 'emerald'
                }
                targetAnchor="#section-seo"
                unavailable={htmlUnavailable}
              />

              <CircularGaugeKpi
                label="補助チェック"
                primaryText={
                  htmlUnavailable
                    ? '未計測'
                    : `${report.seoSummary.recommendedPass}/${report.seoSummary.recommendedTotal}`
                }
                subLabel={
                  htmlUnavailable
                    ? 'HTML取得制限'
                    : `構造化データ ${report.jsonLd.validCount}件`
                }
                ratio={
                  report.seoSummary.recommendedTotal > 0
                    ? report.seoSummary.recommendedPass / report.seoSummary.recommendedTotal
                    : 0
                }
                tone={
                  htmlUnavailable
                    ? 'slate'
                    : report.seoSummary.recommendedHints === 0
                      ? 'emerald'
                      : report.seoSummary.recommendedPass === 0
                        ? 'amber'
                        : 'blue'
                }
                targetAnchor="#section-seo"
                unavailable={htmlUnavailable}
              />

              <CircularGaugeKpi
                label="初期HTMLメイン本文"
                primaryText={htmlUnavailable ? '未計測' : mainChars.toLocaleString('ja-JP')}
                secondaryUnit={htmlUnavailable ? undefined : '文字'}
                subLabel={
                  htmlUnavailable
                    ? 'HTML取得制限'
                    : `全体 ${report.rawText.visibleCharCount.toLocaleString('ja-JP')}文字 · 比率 ${report.rawText.textToHtmlRatio}%`
                }
                ratio={
                  report.rawText.suspectedClientOnlySpa
                    ? 0.08
                    : Math.min(1, mainChars / 150)
                }
                tone={
                  htmlUnavailable
                    ? 'slate'
                    : report.rawText.suspectedClientOnlySpa
                      ? 'red'
                      : mainChars >= 120
                        ? 'emerald'
                        : 'amber'
                }
                targetAnchor="#section-raw-text"
                unavailable={htmlUnavailable}
              />
            </div>

            {/* Quiet PSI-style Dual Shape + Color Legend */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[11.5px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <PsiStatusShape status="fail" size={9} />
                要対応（赤）
              </span>
              <span className="inline-flex items-center gap-1.5">
                <PsiStatusShape status="warn" size={9} />
                確認推奨（黄）
              </span>
              <span className="inline-flex items-center gap-1.5">
                <PsiStatusShape status="pass" size={9} />
                OK（緑）
              </span>
              <span className="print-hidden hidden sm:inline text-slate-400">
                — 各リングを押すと該当セクションへ移動します
              </span>
            </div>
          </div>

          {/* Priority Top 3 Actions Strip (PSI-style impact-ranked immediate action list) */}
          {priorityActions.length > 0 && (
            <div className="mt-5 border-t border-slate-200/80 pt-5">
              <div className="print-keep-with-next flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="priority-title text-slate-900">
                  優先して確認する項目
                </h2>
                <span className="text-xs text-slate-500">
                  {priorityActions.length}件
                </span>
              </div>

              <ol className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200/80 bg-slate-50/45">
                {priorityActions.map((act) => (
                  <li
                    key={act.id}
                    className="print-avoid-break flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 font-mono text-xs font-bold tabular-nums text-slate-400">
                        {act.rank}.
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <PsiStatusShape status={act.severity} size={10} />
                          <span className="text-[13.5px] font-semibold text-slate-900">
                            <RichGlossaryText text={act.title} />
                          </span>
                          <span
                            className={`text-[11.5px] font-semibold ${
                              act.impact === 'high' ? 'text-red-700' : 'text-amber-700'
                            }`}
                          >
                            {act.impactLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                          <RichGlossaryText text={act.summary} />
                        </p>
                      </div>
                    </div>

                    <div className="print-hidden shrink-0 pl-5 sm:pl-0">
                      {act.generatorTab ? (
                        <button
                          type="button"
                          onClick={() => onOpenGeneratorForReport(report, act.generatorTab)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-slate-50 whitespace-nowrap"
                        >
                          {act.actionLabel}
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </button>
                      ) : (
                        <a
                          href={act.targetAnchor}
                          onClick={(e) => {
                            const el = document.getElementById(act.targetAnchor.replace(/^#/, ''));
                            if (el) {
                              e.preventDefault();
                              el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          {act.actionLabel}
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        {/* Clean In-Report Quick Jump Bar with Mobile Horizontal-Scroll Fade Cue */}
        <div className="print-hidden relative border-t border-slate-200/80 bg-slate-50/75">
          <nav
            aria-label="レポート内セクション移動"
            className="flex items-center gap-5 overflow-x-auto px-5 py-3 pr-10 text-[13px] sm:gap-6 sm:px-6"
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
          </nav>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#F8FAFC] to-transparent md:hidden"
          />
        </div>

        {/* Universal, Never-Clipped Glossary Tooltip Hint Bar (Desktop Hover + Mobile Tap) */}
        <div className="print-hidden flex items-center justify-between gap-2 rounded-b-xl border-t border-slate-200/60 bg-white px-5 py-2 text-[11.5px] text-slate-500 sm:px-6">
          <span className="inline-flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="hidden sm:inline">
              点線つきの専門用語にカーソルを合わせると、初心者向けの用語解説が表示されます。
            </span>
            <span className="sm:hidden">
              点線つきの専門用語をタップすると解説が表示されます（上のメニューは左右にスクロール可）
            </span>
          </span>
        </div>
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
              1. 検索・AIボット別の指定（
              <TermTooltip termId="robots-txt">robots.txt</TermTooltip>）
            </h2>
            <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">
              {report.redirectCount > 0 ? '最終URL' : 'このURL'}に対する{report.robots.bots.length}種の robots.txt 上の指定を示します。利用者が依頼した取得や、収集済みデータの利用には提供元ごとの扱いがあります。実際の訪問・学習・引用は未計測です。
              <span className="print-hidden">下のカードをクリックすると役割で絞り込めます。</span>
            </p>
          </div>

          {botRoleFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setBotRoleFilter('all')}
              className="print-hidden self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap lg:self-auto shrink-0"
            >
              すべて表示に戻す（{report.robots.bots.length}種）
            </button>
          )}
        </div>

        {/* Human-Friendly Clickable 4-Role Overview Strip */}
        <div className="print-grid-4 print-avoid-break grid grid-cols-2 divide-x divide-y divide-slate-200/80 border-b border-slate-200/80 lg:grid-cols-4 lg:divide-y-0">
          {roleCards.map((card) => {
            const active = effectiveBotRoleFilter === card.role;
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
                <div className={`mt-1.5 font-mono text-base font-bold tabular-nums ${searchAllowed === null ? 'text-slate-600' : card.tone}`}>
                  {card.stat}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{card.hint}</div>
              </button>
            );
          })}
        </div>

        {report.robots.summary.hasAccidentalAiSearchBlock && (
          <div className="print-avoid-break border-b border-amber-200 bg-amber-50/80 px-6 py-4 text-[13.5px] leading-[1.75] text-amber-950">
            <strong className="font-semibold">AI検索・引用ボットへの拒否指定があります。</strong>
            このURLの対象は {report.robots.bots.filter(b => b.role === 'ai-search' && b.status === 'blocked').map(b => b.userAgent).join('・')} です。「AI学習だけ拒否して、AI検索は許可する」構成にしたい場合は、修正コード生成から専用テンプレートを作成できます。
          </div>
        )}

        {(!report.robots.found || report.robots.truncated) && (
          <div className="print-avoid-break border-b border-slate-200/80 bg-slate-50 px-6 py-3.5 text-[13.5px] leading-relaxed text-slate-600">
            <RichGlossaryText
              text={robotsEvidenceNote(report.robots, report.isManual)}
            />
          </div>
        )}

        {routeIssue && <p className="border-b border-slate-200 px-6 py-3 text-sm"><strong>{routeIssue.headline}。</strong> {routeIssue.detail}</p>}
        <table className="audit-print-table bot-print-table" aria-label="ボット別の巡回設定">
          <thead><tr><th>ボット名 / User-Agent</th><th>役割</th><th>判定</th><th>判定の根拠</th></tr></thead>
          <tbody>{report.robots.bots.map(bot => <tr key={bot.userAgent}>
            <td><strong>{bot.name}</strong><small>{bot.userAgent} · {bot.provider}</small></td>
            <td>{bot.roleLabel}</td><td><BotStatusLabel status={bot.status} /></td>
            <td>{bot.note}<small>{botPolicyNote(bot.userAgent)}</small></td>
          </tr>)}</tbody>
        </table>
        {/* Desktop Column Header */}
        <div className="print-hidden hidden border-b border-slate-200/80 bg-slate-50/70 px-6 py-3 text-xs font-semibold text-slate-500 md:grid md:grid-cols-12 md:gap-4">
          <div className="md:col-span-4">
            ボット名 / <TermTooltip termId="user-agent">User-Agent</TermTooltip>
          </div>
          <div className="md:col-span-2">役割</div>
          <div className="md:col-span-2">判定</div>
          <div className="md:col-span-4">判定の根拠</div>
        </div>

        {/* Responsive Card-on-Mobile / Table-on-Desktop Bot List */}
        <div className="print-hidden divide-y divide-slate-100">
          {effectiveBotRoleFilter === 'all'
            ? BOT_ROLE_ORDER.map((group) => {
                const botsInGroup = report.robots.bots.filter(
                  (b) => b.role === group.role
                );
                if (botsInGroup.length === 0) return null;
                return (
                  <Fragment key={group.role}>
                    <div className="print-keep-with-next bg-slate-50/85 px-5 py-2.5 text-[12.5px] font-semibold text-slate-700 sm:px-6">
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
        <div className="print-keep-with-next flex flex-col gap-3.5 border-b border-slate-200/80 px-5 py-5 sm:px-6">
          <div>
            <h2 className="text-[17px] font-bold leading-snug text-slate-900">
              2. 基礎SEO・HTML構造チェック
              <span className="whitespace-nowrap">（基本5項目・補助5項目）</span>
            </h2>
            <p className="print-hidden mt-1 text-[13.5px] leading-relaxed text-slate-600">
              基本・補助はCrawlLensの分類です。文字数は編集の目安です。未計測・参考情報は集計から除きます。各項目から見直しヒントやGoogle公式ドキュメント・検索品質評価ガイドラインの根拠をその場で開けます。
            </p>
            <p className="print-only mt-1 text-[13px] leading-relaxed text-slate-600">
              基本・補助はCrawlLensの分類です。全{report.seoChecks.length}項目について、いまの設定値と見直しのヒントを一覧表示しています。
            </p>
          </div>

          {!htmlUnavailable && (
            <div className="print-hidden flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="SEO項目フィルタ"
                className="flex flex-wrap sm:flex-nowrap items-center gap-1 rounded-lg bg-slate-100 p-1"
              >
                <button
                  type="button"
                  onClick={() => setSeoFilter('all')}
                  className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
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
                  className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    seoFilter === 'critical'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  基本のみ ({criticalChecks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSeoFilter('issues')}
                  className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    seoFilter === 'issues'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  要確認のみ ({totalSeoIssues})
                </button>
              </div>

              {/* PSI-Style Simple / Detailed View Toggle */}
              <div
                role="group"
                aria-label="表示密度の切替"
                className="flex items-center gap-1 rounded-lg bg-slate-100 p-1"
              >
                <button
                  type="button"
                  onClick={() => setSeoViewMode('simple')}
                  aria-pressed={seoViewMode === 'simple'}
                  className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    seoViewMode === 'simple'
                      ? 'bg-white text-[#1D4ED8] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  シンプル表示
                </button>
                <button
                  type="button"
                  onClick={() => setSeoViewMode('detailed')}
                  aria-pressed={seoViewMode === 'detailed'}
                  className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    seoViewMode === 'detailed'
                      ? 'bg-white text-[#1D4ED8] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  詳細表示
                </button>
              </div>

              {filteredChecks.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAllVisibleRationales}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                  {allVisibleRationalesOpen ? '根拠をすべて閉じる' : '根拠をすべて開く'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* 3-Zone Threshold Range Bars (Title / Meta Description / Initial HTML Main Text) */}
        {!htmlUnavailable && (
          <div className="print-avoid-break border-b border-slate-200/80 bg-slate-50/40 px-5 py-4 sm:px-6">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-xs font-semibold text-slate-700">
                タイトル・説明文・本文量の編集目安
              </div>
              <div className="text-[11px] text-slate-500">
                丸いピンが現在の設定値です
              </div>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
              {thresholdMetrics.map((metric) => (
                <ThresholdRangeBar key={metric.id} metric={metric} />
              ))}
            </div>
          </div>
        )}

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
                  {sitemapLabel(report.sitemap, report.isManual)}
                </strong>
              </div>
            )}
          </div>
        ) : filteredChecks.length === 0 ? (
          <div className="px-6 py-7 text-[14px] font-medium text-emerald-700">
            選択中の条件に該当する確認項目はありません。
          </div>
        ) : (
          <div className="print-hidden">
            {/* Detailed screen view */}
            <div
              className={`print-keep-with-next hidden border-b border-slate-200/80 bg-slate-50/70 px-6 py-2.5 text-xs font-semibold text-slate-500 print:grid print:grid-cols-12 print:gap-5 ${
                effectiveSeoViewMode === 'detailed' ? 'md:grid md:grid-cols-12 md:gap-5' : ''
              }`}
            >
              <div className="md:col-span-4 print:col-span-4">判定 / チェック項目</div>
              <div className="md:col-span-4 print:col-span-4">いまの設定値</div>
              <div className="md:col-span-4 print:col-span-4">見直しのヒント</div>
            </div>

            {/* Actionable Issues First (Sorted Fail -> Warn, Critical -> Recommended) */}
            {activeSeoIssues.length > 0 ? (
              <div>
                <div className="print-keep-with-next border-b border-slate-100 bg-slate-50/85 px-5 py-2.5 text-[12.5px] font-semibold text-slate-700 sm:px-6">
                  要対応・確認推奨（{activeSeoIssues.length}件）
                  <span className="ml-2 font-normal text-slate-500">
                    — 優先度の高い項目から並べています
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {activeSeoIssues.map((item) => (
                    <SeoCheckRow
                      key={item.id}
                      item={item}
                      viewMode={effectiveSeoViewMode}
                      showPriorityMeta={true}
                      isRationaleOpen={expandedRationaleIds.includes(item.id)}
                      onToggleRationale={toggleRationale}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 border-b border-slate-100 bg-emerald-50/50 px-5 py-4 text-[13.5px] font-semibold text-emerald-800 sm:px-6">
                <PsiStatusShape status="pass" size={11} />
                要対応・確認推奨の項目はありません（選択中の対象 {filteredChecks.length}項目）
              </div>
            )}

            {/* PSI-Style Collapsible "Passed Audits" Bar (Collapsed by Default, Auto-Expanded in Print/PDF) */}
            {passedSeoChecks.length > 0 && (
              <div className="border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setShowPassedChecks((v) => !v)}
                  aria-expanded={effectiveShowPassedChecks}
                  className="print-keep-with-next flex w-full items-center justify-between gap-3 bg-slate-50/75 px-5 py-3.5 text-left transition-colors hover:bg-slate-100/75 sm:px-6"
                >
                  <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-slate-800">
                    <PsiStatusShape status="pass" size={10} />
                    確認済み・参考情報（{passedSeoChecks.length}件）
                    <span className="hidden font-normal text-slate-500 sm:inline">
                      — 未計測の項目を含む
                    </span>
                  </span>
                  <span className="print-hidden inline-flex items-center gap-1 text-xs font-semibold text-slate-600 whitespace-nowrap shrink-0">
                    {effectiveShowPassedChecks ? '折りたたむ' : '表示する'}
                    {effectiveShowPassedChecks ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    )}
                  </span>
                </button>

                <div
                  className={
                    effectiveShowPassedChecks
                      ? 'divide-y divide-slate-100 border-t border-slate-100'
                      : 'hidden print:block divide-y divide-slate-100 border-t border-slate-100'
                  }
                >
                  {passedSeoChecks.map((item) => (
                    <SeoCheckRow
                      key={item.id}
                      item={item}
                      viewMode={effectiveSeoViewMode}
                      showPriorityMeta={true}
                      isRationaleOpen={expandedRationaleIds.includes(item.id)}
                      onToggleRationale={toggleRationale}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!htmlUnavailable && <table className="audit-print-table seo-print-table" aria-label="SEOのチェック項目">
          <thead><tr><th>判定 / チェック項目</th><th>いまの設定値</th><th>見直しのヒント</th></tr></thead>
          <tbody>{[...activeSeoIssues, ...passedSeoChecks].map(item => <Fragment key={item.id}>
            <tr><td><StatusLabel status={item.status} /><strong className="block">{item.label}</strong>
              <small>{item.priority === 'critical' ? '基本項目' : '補助項目'}</small></td>
              <td>{item.observed}</td><td>{item.guidance}</td></tr>
            {expandedRationaleIds.includes(item.id) && <tr><td colSpan={3}><SeoRationaleInlinePanel check={item} panelId={'print-reason-' + item.id} /></td></tr>}
          </Fragment>)}</tbody>
        </table>}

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
                    {sitemapLabel(report.sitemap, report.isManual)}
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
            <div className="border-t border-slate-200/70 bg-slate-50/40 px-5 py-2.5 text-[11.5px] leading-relaxed text-slate-500 sm:px-6">
              ※ 各項目の「診断の根拠」は、Google 検索セントラル公式ドキュメント・Google 検索品質評価ガイドライン（Search Quality Evaluator Guidelines）・Web 標準仕様の公開内容を要約しています。
            </div>
          </>
        )}
      </section>

      {/* Section 3 & 4: Two-Column Technical Inspection (Stacks cleanly to 1 column on A4 Print) */}
      <div className="print-stack grid grid-cols-1 gap-7 lg:grid-cols-2 lg:items-stretch">
        {/* No-JS Raw Text Preview */}
        <section
          id="section-raw-text"
          className="scroll-mt-20 flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          <div className="border-b border-slate-200/80 px-6 py-5">
            <h2 className="text-[17px] font-bold text-slate-900">
              3. 初期HTMLから抽出した本文（JSなし）
            </h2>
            <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">
              サーバーが返したHTMLから、JavaScriptを実行せずに本文を抽出しました。ブラウザに表示される内容と比べられます。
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
                  <div className="text-xs text-slate-500">メイン本文文字数</div>
                  <div
                    className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                      report.rawText.suspectedClientOnlySpa ? 'text-red-700' : 'text-slate-900'
                    }`}
                  >
                    {mainChars.toLocaleString('ja-JP')}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    全体 {report.rawText.visibleCharCount.toLocaleString('ja-JP')}文字
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-xs text-slate-500">HTML容量</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
                    {(report.rawText.htmlByteLength / 1024).toFixed(1)} KB
                  </div>
                </div>
                <div className="pl-3">
                  <div className="text-xs text-slate-500">
                    <TermTooltip termId="text-ratio">テキスト比率</TermTooltip>
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
                    {report.rawText.textToHtmlRatio}%
                  </div>
                </div>
              </div>

              {mainTextThreshold && (
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/50 px-4 py-3">
                  <ThresholdRangeBar metric={mainTextThreshold} compact />
                </div>
              )}

              {report.rawText.suspectedClientOnlySpa && report.rawText.spaReason && (
                <div className="print-avoid-break space-y-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3.5 text-[13px] leading-[1.75] text-red-800">
                  <div>
                    <strong className="font-semibold">
                      JavaScript依存（<TermTooltip termId="spa">SPA</TermTooltip>）の可能性：
                    </strong>
                    <RichGlossaryText text={report.rawText.spaReason} />
                  </div>
                  <div className="print-hidden">
                    <button
                      type="button"
                      onClick={() => onOpenGeneratorForReport(report, 'spa')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50"
                    >
                      <Code2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      SPA / SSR対策の修正プロンプトを開く
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              <div className="print-avoid-break flex flex-1 flex-col">
                <div className="print-keep-with-next mb-2 text-xs font-semibold text-slate-600">
                  初期HTMLから抽出された文章の抜粋（先頭900文字）
                </div>
                <pre className="min-h-[190px] print:min-h-0 max-h-72 flex-1 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50/80 p-4 font-sans text-[13px] leading-[1.8] text-slate-700">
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
          <div className="print-keep-with-next border-b border-slate-200/80 px-6 py-5">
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
            <div className="print-avoid-break p-6 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-slate-900">
                  <FileCode2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>
                    <TermTooltip termId="schema-org">Schema.org</TermTooltip>{' '}
                    <TermTooltip termId="json-ld">JSON-LD</TermTooltip>
                  </span>
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-600">
                  {htmlUnavailable ? '未計測' : `${report.jsonLd.validCount} / ${report.jsonLd.count} 件でJSON構文を確認`}
                </span>
              </div>

              {htmlUnavailable ? (
                <p className="text-[13.5px] leading-[1.75] text-slate-600">
                  HTML本文が取得できなかったため、JSON-LDの検査はスキップしました。
                </p>
              ) : report.jsonLd.items.length === 0 ? (
                <p className="text-[13.5px] leading-[1.75] text-slate-600">
                  <RichGlossaryText text="初期HTMLにJSON-LDは見つかりませんでした。Microdata・RDFaの検出結果は上の「構造化データの形式と型」で確認できます。" />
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
            <div className="print-avoid-break p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[14.5px] font-semibold text-slate-900">
                  <TermTooltip termId="llms-txt">llms.txt</TermTooltip>（任意の新興規格）
                </span>
                <span
                  className={`text-[13px] font-semibold ${
                    report.llmsTxt.found ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {llmsLabel(report.llmsTxt, report.isManual)}
                </span>
              </div>

              <p className="text-[13.5px] leading-[1.75] text-slate-600">
                <RichGlossaryText text={report.isManual && !report.llmsTxt.found ? 'llms.txt の入力がないため、内容は確認していません。' : report.llmsTxt.note} />
              </p>

              {!report.llmsTxt.found && (
                <p className="rounded-lg border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 text-[12.5px] leading-[1.7] text-slate-600">
                  llms.txt は任意の案内ファイルです。Googleは設置の有無を検索での表示に使いません。 <a className="underline" href="https://developers.google.com/search/docs/fundamentals/ai-optimization-guide" target="_blank" rel="noreferrer">Googleの説明</a>
                </p>
              )}

              {report.llmsTxt.found && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                    <span>見出し: {report.llmsTxt.title ?? 'なし'}</span>
                    <span>リンク数: {report.llmsTxt.linkCount}件</span>
                    <span>llms-full.txt: {assetLabels[report.llmsTxt.fullTxtState ?? (report.llmsTxt.fullTxtFound ? 'found' : 'unknown')]}</span>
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
        {report.isManual
          ? 'この診断票は貼り付けたコードの解析結果です。実際の配信状況や検索順位は計測していません。'
          : '診断時に確認できた技術設定を記録しています。検索順位やAIによる引用実績は計測していません。'}
      </p>

      {/* Formal Print / PDF Footer (Visible only in @media print) */}
      <footer className="print-only print-avoid-break border-t border-slate-300 pt-3 text-[10.5px] leading-relaxed text-slate-500">
        <div className="flex items-center justify-between gap-4">
          <span>CrawlLens（無料SEO・AI検索クローラー技術チェッカー）出力レポート</span>
          <span className="font-mono tabular-nums">
            出力日時: {new Date().toLocaleString('ja-JP')}
          </span>
        </div>
      </footer>

      {/* Report Share & Export Modal */}
      <ShareReportModal
        report={report}
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        onTriggerPdf={handleDownloadPdf}
        onCopyHandoffMemo={handleCopyHandoffMemo}
        onCopyMarkdown={handleCopyMarkdown}
        onDownloadMarkdown={handleDownloadMarkdown}
      />
    </div>
  );
}
