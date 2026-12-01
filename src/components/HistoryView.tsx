import { llmsLabel } from '../shared/assetStatus';
import { isCurrentReport, reportTargetLabel } from '../shared/reportVersion';
import { useMemo, useState } from 'react';
import { ArrowUpRight, Search, Trash2 } from 'lucide-react';
import { formatBotCount } from '../shared/robotsParser';
import type { HistoryEntry, InspectionReport } from '../shared/types';

interface HistoryViewProps {
  entries: HistoryEntry[];
  onOpenReport: (report: InspectionReport) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onJumpToInspector: () => void;
}

export function HistoryView({
  entries,
  onOpenReport,
  onDeleteEntry,
  onClearAll,
  onJumpToInspector,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.finalUrl.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q)
    );
  }, [entries, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            診断履歴（ブラウザ保存）
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            URL診断・HTML貼り付け検証の結果をブラウザ内に最大30件まで保存します。同じURLの修正前後を自動で差分比較できます。
          </p>
        </div>

        {entries.length > 0 && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
                >
                  本当に全消去する
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  キャンセル
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                履歴をすべて消去
              </button>
            )}
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-slate-200/90 bg-white px-6 py-14 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <p className="text-sm font-semibold text-slate-900">
            まだ診断履歴がありません
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            URL診断またはHTML貼り付け検証を実行すると、ここに結果が自動保存されいつでも見返せます。
          </p>
          <button
            type="button"
            onClick={onJumpToInspector}
            className="mt-5 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
          >
            URL診断へ移動する
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3.5">
            <div className="relative w-full max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="URLやサイト名で履歴を絞り込む"
                aria-label="診断履歴を検索"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {filtered.length} / {entries.length} 件表示
            </span>
          </div>

          {filtered.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-500">
              「{query}」に一致する診断履歴は見つかりませんでした。
            </div>
          ) : (
            <>
              {/* Desktop Column Header */}
              <div className="hidden border-b border-slate-200/80 bg-slate-50/70 px-6 py-2.5 text-xs font-semibold text-slate-500 md:grid md:grid-cols-12 md:gap-4">
                <div className="md:col-span-4">対象URL / タイトル</div>
                <div className="md:col-span-2">基礎SEO</div>
                <div className="md:col-span-2">AI検索許可</div>
                <div className="md:col-span-2">診断日時</div>
                <div className="md:col-span-2 text-right">操作</div>
              </div>

              {/* Responsive Card-on-Mobile / Grid-Row-on-Desktop List */}
              <div className="divide-y divide-slate-100">
                {filtered.map((entry) => {
                  const unavailable = Boolean(entry.htmlUnavailable || entry.wafBlocked);
                  const isManual = Boolean(entry.isManual || entry.report?.isManual);
                  return (
                    <div
                      key={entry.id}
                      className="grid grid-cols-1 gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 sm:px-6 md:grid-cols-12 md:items-center md:gap-4"
                    >
                      <div className="min-w-0 md:col-span-4">
                        <button
                          type="button"
                          onClick={() => onOpenReport(entry.report)}
                          className="block max-w-full text-left hover:text-[#1D4ED8]"
                        >
                          <div className="truncate text-[14px] font-semibold text-slate-900">
                            {entry.title || entry.finalUrl}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 truncate font-mono text-xs text-slate-500">
                            {isManual && (
                              <span className="font-sans text-[11px] font-medium text-slate-600 shrink-0">
                                貼り付け検証 ·
                              </span>
                            )}
                            <span className="truncate">{reportTargetLabel(entry.report)}</span>
                          </div>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs md:contents">
                        <div className="font-mono tabular-nums text-slate-800 md:col-span-2">
                          <span className="mr-1 font-sans text-slate-400 md:hidden">SEO:</span>
                          {unavailable ? (
                            <span className="font-sans text-slate-500">
                              {isManual ? 'HTML未入力' : `取得制限（HTTP ${entry.httpStatus}）`}
                            </span>
                          ) : (
                            <>
                              <span>
                                {entry.seoPass} / {entry.seoTotal}
                              </span>
                              {typeof entry.criticalIssues === 'number' &&
                                entry.criticalIssues > 0 && (
                                  <span className="ml-1.5 font-sans text-[11px] font-medium text-red-700">
                                    基本要確認 {entry.criticalIssues}
                                  </span>
                                )}
                            </>
                          )}
                        </div>

                        <div className="font-mono tabular-nums md:col-span-2">
                          <span className="mr-1 font-sans text-slate-400 md:hidden">AI検索:</span>
                          <span
                            className={
                              entry.aiSearchAllowed === null
                                ? 'font-sans font-semibold text-slate-600'
                                : entry.aiSearchAllowed < entry.aiSearchTotal
                                ? 'font-semibold text-red-700'
                                : 'font-semibold text-emerald-700'
                            }
                          >
                            {formatBotCount(entry.aiSearchAllowed, entry.aiSearchTotal)}
                          </span>
                          <span className="ml-2 font-sans text-[11px] text-slate-400">
                            {isCurrentReport(entry.report) ? 'llms.txt ' + llmsLabel(entry.report.llmsTxt, entry.isManual) : '以前の判定基準'}
                          </span>
                        </div>

                        <div className="font-mono text-xs tabular-nums text-slate-500 md:col-span-2">
                          {new Date(entry.inspectedAt).toLocaleString('ja-JP')}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 md:col-span-2">
                        <button
                          type="button"
                          onClick={() => onOpenReport(entry.report)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          開く
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          aria-label={`${entry.finalUrl} の履歴を削除`}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
