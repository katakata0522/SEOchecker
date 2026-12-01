import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  Link2,
  Mail,
  MessageSquareText,
  Share2,
  X,
} from 'lucide-react';
import { copyTextToClipboard } from '../shared/generators';
import {
  buildLiveReinspectShareUrl,
  buildShareSummaryText,
  buildSnapshotShareUrl,
  buildSocialShareLinks,
} from '../shared/reportShare';
import type { InspectionReport } from '../shared/types';

interface ShareReportModalProps {
  report: InspectionReport;
  isOpen: boolean;
  onClose: () => void;
  onTriggerPdf: () => void;
  onCopyHandoffMemo: () => Promise<boolean>;
  onCopyMarkdown: () => Promise<boolean>;
  onDownloadMarkdown: () => void;
}

type ShareMode = 'snapshot' | 'live';

export function ShareReportModal({
  report,
  isOpen,
  onClose,
  onTriggerPdf,
  onCopyHandoffMemo,
  onCopyMarkdown,
  onDownloadMarkdown,
}: ShareReportModalProps) {
  const canUseLiveLink = !report.isDemo && !report.isManual;
  const [shareMode, setShareMode] = useState<ShareMode>('snapshot');
  const [snapshotUrl, setSnapshotUrl] = useState<string>('');
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [snapshotError, setSnapshotError] = useState('');
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const baseOriginAndPath =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://crawllens.example/';

  const liveUrl = useMemo(
    () => (canUseLiveLink ? buildLiveReinspectShareUrl(baseOriginAndPath, report.inputUrl || report.finalUrl) : ''),
    [baseOriginAndPath, canUseLiveLink, report.inputUrl, report.finalUrl]
  );

  // Build compressed stateless snapshot URL whenever modal opens for a report
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setShareMode('snapshot');
    setFeedback(null);
    setSnapshotLoading(true);
    setSnapshotUrl('');
    setSnapshotError('');

    void buildSnapshotShareUrl(baseOriginAndPath, report).then(({ url }) => {
      if (cancelled) return;
      setSnapshotUrl(url);
    }).catch((error: unknown) => {
      if (!cancelled) setSnapshotError(error instanceof RangeError ? error.message : '共有リンクを作成できませんでした。PDFまたはMarkdownで共有できます。');
    }).finally(() => {
      if (!cancelled) setSnapshotLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, baseOriginAndPath, report]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    closeBtnRef.current?.focus();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isSnapshotPending = snapshotLoading && shareMode === 'snapshot';
  const activeShareUrl = shareMode === 'live' && canUseLiveLink ? liveUrl : snapshotUrl;

  // Social intent URLs have practical query length ceilings (~2000 chars);
  // for live URLs with long snapshots, use the compact live URL for X/LINE sharing.
  const socialUsesShortLiveUrl =
    shareMode === 'snapshot' && snapshotUrl.length > 1600 && canUseLiveLink;
  const socialTargetUrl = socialUsesShortLiveUrl ? liveUrl : activeShareUrl;

  const socialLinks = buildSocialShareLinks(report, socialTargetUrl, activeShareUrl);
  const supportsWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const showFeedback = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setFeedback({ tone, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 2800);
  };

  const handleCopyUrl = async () => {
    if (!activeShareUrl) return;
    const ok = await copyTextToClipboard(activeShareUrl);
    if (ok) {
      showFeedback(
        shareMode === 'snapshot'
          ? '診断結果スナップショットURLをコピーしました'
          : '自動再診断リンクをコピーしました'
      );
    } else {
      urlInputRef.current?.select();
      showFeedback('自動コピーできませんでした。URL欄を選択してコピーしてください。', 'err');
    }
  };

  const handleCopySummary = async () => {
    if (isSnapshotPending) return;
    const text = buildShareSummaryText(report, activeShareUrl || undefined);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      showFeedback(activeShareUrl ? '要約テキストと共有URLをコピーしました' : '要約テキストをコピーしました');
    } else {
      showFeedback('クリップボードへのコピーに失敗しました。', 'err');
    }
  };

  const handleNativeShare = async () => {
    if (!supportsWebShare || !activeShareUrl) return;
    try {
      await navigator.share({
        title: `【CrawlLens診断結果】${report.meta.title || report.finalUrl}`,
        text: buildShareSummaryText(report),
        url: activeShareUrl,
      });
    } catch {
      // Ignore user cancellation
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="share-report-modal-title"
      className="print-hidden m-auto w-[calc(100%-1.5rem)] max-w-xl max-h-[90dvh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-slate-900/45"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const elements = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:enabled, a[href], input:enabled, [tabindex="0"]'))
          .filter(element => element.getClientRects().length > 0);
        const first = elements[0], last = elements.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }}
    >
      <div>
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="share-report-modal-title"
              className="flex items-center gap-2 text-[16px] font-bold text-slate-900"
            >
              <Share2 className="h-4 w-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
              診断結果を共有・出力
            </h2>
            <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
              {report.finalUrl}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="共有モーダルを閉じる"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          {/* Feedback Toast */}
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-semibold ${
                feedback.tone === 'err'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {feedback.tone === 'ok' && (
                <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Share Link Section */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-slate-900">共有リンク</span>
              <span className="text-[11px] text-slate-500">
                サーバーへ保存せずURL内で完結します
              </span>
            </div>

            {canUseLiveLink && (
              <div
                role="tablist"
                aria-label="共有リンクの種類"
                className="grid grid-cols-1 gap-1.5 rounded-lg bg-slate-100 p-1 sm:grid-cols-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={shareMode === 'snapshot'}
                  onClick={() => setShareMode('snapshot')}
                  className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                    shareMode === 'snapshot'
                      ? 'border-[#1D4ED8]/35 bg-white text-slate-900 shadow-xs'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <div
                    className={`font-semibold ${
                      shareMode === 'snapshot' ? 'text-[#1D4ED8]' : 'text-slate-800'
                    }`}
                  >
                    この結果をそのまま共有
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    いまの数値・判定を固定表示
                  </div>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={shareMode === 'live'}
                  onClick={() => setShareMode('live')}
                  className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                    shareMode === 'live'
                      ? 'border-[#1D4ED8]/35 bg-white text-slate-900 shadow-xs'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <div
                    className={`font-semibold ${
                      shareMode === 'live' ? 'text-[#1D4ED8]' : 'text-slate-800'
                    }`}
                  >
                    開いて最新を再診断
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    短いURLで毎回リアルタイム計測
                  </div>
                </button>
              </div>
            )}

            {shareMode === 'snapshot' && <p className="text-xs leading-relaxed text-slate-600">リンクには診断値と、本文・robots.txt・llms.txtの抜粋が含まれます。</p>}
            {shareMode === 'snapshot' && snapshotError && <p role="alert" className="text-sm text-amber-900">{snapshotError}</p>}
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                ref={urlInputRef}
                type="text"
                readOnly
                value={isSnapshotPending ? '共有URLを生成中...' : activeShareUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="共有用URL"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                disabled={!activeShareUrl || isSnapshotPending}
                onClick={handleCopyUrl}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                リンクをコピー
              </button>
            </div>

            <p className="text-[11.5px] leading-relaxed text-slate-500">
              {shareMode === 'snapshot'
                ? '診断データ自体を圧縮してURLの末尾（#share=...）に埋め込むため、受け取った相手はサーバー照会なしで同じ結果をそのまま確認できます。'
                : '相手がリンクを開くと、対象URLをその場で自動診断して最新の結果を表示します（URLが短いためチャットやSNS投稿に向いています）。'}
            </p>
          </div>

          {/* Direct Channels Row */}
          <div className="space-y-2 border-t border-slate-200/80 pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[13px] font-bold text-slate-900">
                {report.isManual ? 'チャット・メールで送る' : 'チャット・メール・SNSで送る'}
              </span>
              {socialUsesShortLiveUrl && (
                <span className="text-[11px] text-slate-500">
                  ※ X・LINE共有には短い再診断URLを使用します
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isSnapshotPending}
                onClick={handleCopySummary}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                {activeShareUrl ? '要約＋URLをコピー' : '要約をコピー'}
              </button>

              {supportsWebShare && (
                <button
                  type="button"
                  disabled={!activeShareUrl || isSnapshotPending}
                  onClick={handleNativeShare}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <Share2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  端末の共有メニュー
                </button>
              )}

              <a
                href={socialTargetUrl && !isSnapshotPending ? socialLinks.mailtoUrl : undefined}
                    aria-disabled={!socialTargetUrl || isSnapshotPending}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Mail className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                メール作成
              </a>

              {!report.isManual && (
                <>
                  <a
                    href={socialTargetUrl && !isSnapshotPending ? socialLinks.xUrl : undefined}
                    aria-disabled={!socialTargetUrl || isSnapshotPending}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Xで共有
                    <ExternalLink className="h-3 w-3 text-slate-400" aria-hidden="true" />
                  </a>

                  <a
                    href={socialTargetUrl && !isSnapshotPending ? socialLinks.lineUrl : undefined}
                    aria-disabled={!socialTargetUrl || isSnapshotPending}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    LINEで送る
                    <ExternalLink className="h-3 w-3 text-slate-400" aria-hidden="true" />
                  </a>
                </>
              )}
            </div>
          </div>

          {/* Document Export & Handoff Actions */}
          <div className="space-y-2 border-t border-slate-200/80 pt-4">
            <div className="text-[13px] font-bold text-slate-900">提出・引き継ぎ用のファイル出力</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTriggerPdf();
                }}
                className="flex items-start gap-2.5 rounded-lg border border-slate-900 bg-slate-900 px-3.5 py-3 text-left text-white hover:bg-slate-800 sm:col-span-2"
              >
                <FileDown className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold">
                    PDFレポートとして保存（印刷ダイアログを開く）
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-slate-300">
                    全チェック項目と合格項目をA4提出用に自動整形して出力します
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const ok = await onCopyHandoffMemo();
                  if (ok) {
                    showFeedback('制作会社・担当者向けの依頼メモをコピーしました');
                  } else {
                    showFeedback('クリップボードへのコピーに失敗しました。', 'err');
                  }
                }}
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:bg-slate-50"
              >
                <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">依頼メモをコピー</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">制作会社・社内チャット向け</div>
                </div>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const ok = await onCopyMarkdown();
                  if (ok) {
                    showFeedback('詳細レポート（Markdown）をコピーしました');
                  } else {
                    showFeedback('クリップボードへのコピーに失敗しました。', 'err');
                  }
                }}
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:bg-slate-50"
              >
                <Copy className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">Markdownをコピー</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Notion・GitHub等に貼付</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onDownloadMarkdown();
                  showFeedback('Markdownファイル（.md）をダウンロードしました');
                }}
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:bg-slate-50 sm:col-span-2"
              >
                <Download className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">
                    Markdownファイル（.md）をダウンロード
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    全13ボット・全チェック項目のテキスト記録として保存
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
