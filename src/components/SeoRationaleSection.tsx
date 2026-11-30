import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Info,
  XCircle,
} from 'lucide-react';
import { getSeoCheckRationale } from '../shared/seoRationale';
import type { CheckSeverity, InspectionReport, SeoCheckItem } from '../shared/types';
import { safeExternalHref } from '../shared/urlSecurity';
import { RichGlossaryText } from './TermTooltip';

interface SeoRationaleSectionProps {
  report: InspectionReport;
  focusedCheckId: string | null;
  focusRequestTick: number;
}

function VerdictBadge({ status }: { status: CheckSeverity }) {
  if (status === 'fail') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        要対応（fail）
      </span>
    );
  }
  if (status === 'warn') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        確認推奨（warn）
      </span>
    );
  }
  if (status === 'pass') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        OK（pass）
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 whitespace-nowrap">
      <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      情報
    </span>
  );
}

function buildDefaultExpandedIds(checks: SeoCheckItem[]): string[] {
  const fails = checks.filter((c) => c.status === 'fail').map((c) => c.id);
  if (fails.length > 0) return fails;
  const firstWarn = checks.find((c) => c.status === 'warn');
  if (firstWarn) return [firstWarn.id];
  return checks.length > 0 ? [checks[0].id] : [];
}

export function SeoRationaleSection({
  report,
  focusedCheckId,
  focusRequestTick,
}: SeoRationaleSectionProps) {
  const htmlUnavailable = Boolean(report.htmlUnavailable || report.wafBlocked);
  const [filter, setFilter] = useState<'all' | 'issues' | 'pass'>('all');
  const [expandedIds, setExpandedIds] = useState<string[]>(() =>
    buildDefaultExpandedIds(report.seoChecks)
  );

  // Reset expansion cleanly when a different report is loaded
  useEffect(() => {
    setFilter('all');
    setExpandedIds(buildDefaultExpandedIds(report.seoChecks));
  }, [report.id]);

  // Expand and scroll cleanly when a user clicks "根拠を見る" from Section 2
  useEffect(() => {
    if (!focusedCheckId || focusRequestTick === 0) return;
    setFilter('all');
    setExpandedIds((prev) => (prev.includes(focusedCheckId) ? prev : [...prev, focusedCheckId]));
    window.requestAnimationFrame(() => {
      const target = document.getElementById(`rationale-item-${focusedCheckId}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [focusedCheckId, focusRequestTick]);

  const rationaleItems = useMemo(
    () =>
      report.seoChecks.map((check) => ({
        check,
        rationale: getSeoCheckRationale(check),
      })),
    [report.seoChecks]
  );

  if (htmlUnavailable || report.seoChecks.length === 0) {
    return null;
  }

  const issueCount = rationaleItems.filter(
    ({ check }) => check.status === 'fail' || check.status === 'warn'
  ).length;
  const passCount = rationaleItems.filter(({ check }) => check.status === 'pass').length;

  const visibleItems =
    filter === 'all'
      ? rationaleItems
      : filter === 'issues'
        ? rationaleItems.filter(
            ({ check }) => check.status === 'fail' || check.status === 'warn'
          )
        : rationaleItems.filter(({ check }) => check.status === 'pass');

  const allVisibleExpanded =
    visibleItems.length > 0 && visibleItems.every(({ check }) => expandedIds.includes(check.id));

  const toggleItem = (id: string) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleAllVisible = () => {
    const visibleIds = visibleItems.map(({ check }) => check.id);
    if (allVisibleExpanded) {
      setExpandedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setExpandedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  return (
    <section
      id="section-rationale"
      className="scroll-mt-20 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
    >
      {/* Header + Filter Controls */}
      <div className="flex flex-col gap-3.5 border-b border-slate-200/80 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-4.5 w-4.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
            <h2 className="text-[17px] font-bold text-slate-900">
              診断の根拠（Google公式ドキュメント・検索品質評価ガイドライン）
            </h2>
          </div>
          <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">
            各SEOチェック項目がなぜ「OK / 確認推奨 / 要対応」と判定されたのか、判定基準と Google 検索セントラル公式ドキュメント・検索品質評価ガイドラインの該当要点とともに解説します。
          </p>
        </div>

        <div className="print-hidden flex flex-wrap items-center gap-2 self-start lg:self-auto shrink-0">
          <div
            role="group"
            aria-label="診断の根拠フィルタ"
            className="flex flex-wrap sm:flex-nowrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                filter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              全項目 ({rationaleItems.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('issues')}
              className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                filter === 'issues'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              要対応・確認推奨 ({issueCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('pass')}
              className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                filter === 'pass'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              OKのみ ({passCount})
            </button>
          </div>

          {visibleItems.length > 0 && (
            <button
              type="button"
              onClick={handleToggleAllVisible}
              className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {allVisibleExpanded ? 'すべて閉じる' : 'すべて開く'}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Rationale List */}
      {visibleItems.length === 0 ? (
        <div className="px-6 py-6 text-[13.5px] text-slate-600">
          該当する判定区分の項目はありません。
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80">
          {visibleItems.map(({ check, rationale }) => {
            const isOpen = expandedIds.includes(check.id);
            const isHighlighted = focusedCheckId === check.id && focusRequestTick > 0;
            const rowTint =
              check.status === 'fail'
                ? 'bg-red-50/30'
                : check.status === 'warn'
                  ? 'bg-amber-50/20'
                  : 'bg-white';

            return (
              <article
                key={check.id}
                id={`rationale-item-${check.id}`}
                className={`scroll-mt-24 transition-colors ${rowTint} ${
                  isHighlighted ? 'ring-1 ring-inset ring-[#1D4ED8]/35' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleItem(check.id)}
                  aria-expanded={isOpen}
                  aria-controls={`rationale-panel-${check.id}`}
                  className="flex w-full items-start justify-between gap-4 px-6 py-4 text-left hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <VerdictBadge status={check.status} />
                      <h3 className="text-[14.5px] font-bold text-slate-900">{check.label}</h3>
                      <span className="text-[11.5px] font-medium text-slate-500">
                        {check.priority === 'critical' ? '必須の基本項目' : '推奨・加点項目'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-slate-700">
                      {rationale.verdictSummary}
                    </p>
                  </div>

                  <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-slate-500 shrink-0">
                    <span className="hidden sm:inline">{isOpen ? '閉じる' : '詳細・根拠'}</span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                </button>

                {isOpen && (
                  <div
                    id={`rationale-panel-${check.id}`}
                    className="border-t border-slate-100 bg-white px-6 pb-5 pt-4 space-y-4"
                  >
                    {/* Observed Value & Mechanical Criteria */}
                    <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200/80 bg-[#FAFBFD] p-4 text-[13px] md:grid-cols-2">
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-semibold text-slate-500">
                          今回の実測値
                        </div>
                        <div className="mt-1 font-medium text-slate-900 break-words">
                          {check.observed}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-semibold text-slate-500">
                          CrawlLens の判定基準
                        </div>
                        <div className="mt-1 leading-relaxed text-slate-700">
                          <RichGlossaryText text={rationale.criteriaRule} />
                        </div>
                      </div>
                    </div>

                    {/* Detailed Explanation */}
                    <div>
                      <div className="text-xs font-semibold text-slate-500">
                        検索エンジン・AIクローラーへの影響と詳細解説
                      </div>
                      <p className="mt-1.5 text-[13.5px] leading-[1.8] text-slate-700">
                        <RichGlossaryText text={rationale.detailedExplanation} />
                      </p>
                    </div>

                    {/* Official Citations */}
                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold text-slate-500">
                        公式ドキュメント・ガイドラインの該当箇所（要点）
                      </div>
                      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                        {rationale.citations.map((cite, idx) => {
                          const safeUrl = safeExternalHref(cite.url);
                          const sourceTone =
                            cite.sourceType === 'quality-guidelines'
                              ? 'text-indigo-700'
                              : cite.sourceType === 'google-docs'
                                ? 'text-[#1D4ED8]'
                                : 'text-slate-700';

                          return (
                            <blockquote
                              key={`${cite.title}-${idx}`}
                              className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-200/90 bg-slate-50/70 p-4"
                            >
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                                  <span className={`text-[11.5px] font-semibold ${sourceTone}`}>
                                    {cite.sourceLabel}
                                  </span>
                                  {cite.section && (
                                    <span className="text-[11px] text-slate-500">
                                      {cite.section}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[13px] font-bold text-slate-900">
                                  {cite.title}
                                </div>
                                <p className="text-[12.5px] leading-[1.75] text-slate-700">
                                  <RichGlossaryText text={cite.quote} />
                                </p>
                              </div>

                              {safeUrl && (
                                <div className="pt-1 border-t border-slate-200/70">
                                  <a
                                    href={safeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                                  >
                                    一次資料（公式ページ）を確認
                                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  </a>
                                </div>
                              )}
                            </blockquote>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Honest Reference Note */}
      <div className="border-t border-slate-200/80 bg-slate-50/60 px-6 py-3 text-xs leading-relaxed text-slate-500">
        ※ 各カードの解説文は、Google 検索セントラル公式ドキュメント・Google 検索品質評価ガイドライン（Search Quality Evaluator Guidelines）・Web 標準仕様の公開内容を日本語で分かりやすく要約したものです。原文は「一次資料（公式ページ）を確認」リンクから直接参照できます。
      </div>
    </section>
  );
}
