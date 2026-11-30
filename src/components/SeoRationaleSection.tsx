import { useMemo } from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { getSeoCheckRationale } from '../shared/seoRationale';
import type { SeoCheckItem } from '../shared/types';
import { safeExternalHref } from '../shared/urlSecurity';
import { RichGlossaryText } from './TermTooltip';

interface SeoRationaleInlinePanelProps {
  check: SeoCheckItem;
  panelId: string;
}

/**
 * Inline expandable rationale panel rendered directly beneath each SEO check row
 * so users never have to ping-pong scroll between a checklist and a duplicate rationale list.
 */
export function SeoRationaleInlinePanel({ check, panelId }: SeoRationaleInlinePanelProps) {
  const rationale = useMemo(() => getSeoCheckRationale(check), [check]);

  return (
    <div
      id={panelId}
      className="border-t border-slate-200/75 bg-[#FAFBFD] px-5 py-4.5 sm:px-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4ED8]">
          <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          診断の根拠（Google公式ドキュメント・検索品質評価ガイドライン）
        </div>
        <span className="text-[11.5px] text-slate-500">
          {check.status === 'fail'
            ? '要対応（fail）'
            : check.status === 'warn'
              ? '確認推奨（warn）'
              : check.status === 'pass'
                ? 'OK（pass）'
                : '情報'}
        </span>
      </div>

      {/* Verdict Summary + Mechanical Criteria */}
      <div className="rounded-lg border border-slate-200/85 bg-white p-3.5 text-[13px] space-y-2">
        <p className="font-semibold leading-relaxed text-slate-900">
          <RichGlossaryText text={rationale.verdictSummary} />
        </p>
        <div className="border-t border-slate-100 pt-2 text-[12.5px] leading-[1.7] text-slate-600">
          <span className="font-semibold text-slate-700">CrawlLens の判定基準：</span>
          <RichGlossaryText text={rationale.criteriaRule} />
        </div>
      </div>

      {/* Detailed Explanation */}
      <div>
        <div className="text-xs font-semibold text-slate-500">
          検索エンジン・AIクローラーへの影響と詳細解説
        </div>
        <p className="mt-1 text-[13px] leading-[1.8] text-slate-700">
          <RichGlossaryText text={rationale.detailedExplanation} />
        </p>
      </div>

      {/* Official Citations */}
      <div className="space-y-2">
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
                className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200/90 bg-white p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <span className={`text-[11.5px] font-semibold ${sourceTone}`}>
                      {cite.sourceLabel}
                    </span>
                    {cite.section && (
                      <span className="text-[11px] text-slate-500">{cite.section}</span>
                    )}
                  </div>
                  <div className="text-[13px] font-bold text-slate-900">{cite.title}</div>
                  <p className="text-[12.5px] leading-[1.7] text-slate-700">
                    <RichGlossaryText text={cite.quote} />
                  </p>
                </div>

                {safeUrl && (
                  <div className="border-t border-slate-100 pt-1.5">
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
  );
}
