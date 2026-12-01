import { reportTargetLabel } from '../shared/reportVersion';
import { useEffect, useState } from 'react';
import { Globe, ImageOff } from 'lucide-react';
import type { InspectionReport } from '../shared/types';
import { safeExternalHref } from '../shared/urlSecurity';
import { RichGlossaryText, TermTooltip } from './TermTooltip';

interface SearchSocialPreviewProps {
  report: InspectionReport;
}

function formatGoogleBreadcrumb(finalUrl: string): { host: string; trail: string } {
  try {
    const u = new URL(finalUrl);
    const segments = u.pathname
      .split('/')
      .filter(Boolean)
      .slice(0, 3);
    return {
      host: u.hostname,
      trail: segments.length > 0 ? `${u.hostname} › ${segments.join(' › ')}` : u.hostname,
    };
  } catch {
    return { host: finalUrl, trail: finalUrl };
  }
}

function isPlaceholderImageHost(rawUrl: string): boolean {
  try {
    const hostname = new URL(rawUrl).hostname.toLowerCase();
    return (
      hostname === 'localhost' ||
      hostname === 'example.com' ||
      hostname === 'example.org' ||
      hostname === 'example.net' ||
      hostname === 'example.jp' ||
      hostname.endsWith('.example.com') ||
      hostname.endsWith('.example.org') ||
      hostname.endsWith('.example.net') ||
      hostname.endsWith('.example.jp') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.test') ||
      hostname.endsWith('.invalid')
    );
  } catch {
    return false;
  }
}

export function SearchSocialPreview({ report }: SearchSocialPreviewProps) {
  const htmlUnavailable = Boolean(report.htmlUnavailable || report.wafBlocked);
  const [imageFailed, setImageFailed] = useState(false);
  const [requestedImage, setRequestedImage] = useState<{ reportId: string; url: string } | null>(null);

  const rawOgImage = report.meta.ogImage;
  const isAbsoluteOgImage = rawOgImage ? /^https?:\/\//i.test(rawOgImage) : false;
  const isPlaceholderHost = Boolean(
    isAbsoluteOgImage && rawOgImage && isPlaceholderImageHost(rawOgImage),
  );
  const skipImageLoad = Boolean(report.isDemo || isPlaceholderHost);
  const imageUrl =
    isAbsoluteOgImage && rawOgImage && !skipImageLoad ? safeExternalHref(rawOgImage) : null;
  const needsImageRequest = Boolean(imageUrl && (requestedImage?.reportId !== report.id || requestedImage?.url !== imageUrl));
  const safeOgImage = needsImageRequest ? null : imageUrl;

  useEffect(() => {
    setImageFailed(false);
  }, [rawOgImage, report.id]);

  if (htmlUnavailable) return null;

  const { host, trail } = formatGoogleBreadcrumb(reportTargetLabel(report));
  const displayTitle = report.meta.title || '（title未設定：URLや見出しが自動表示されます）';
  const titleTooLong = report.meta.titleLength > 65;
  const titleNearLimit = report.meta.titleLength > 60 && report.meta.titleLength <= 65;
  const displayDescription =
    report.meta.description ||
    (report.rawText.excerpt
      ? `${report.rawText.excerpt.slice(0, 120)}…`
      : 'meta description が未設定のため、検索エンジンが本文から自動で抜粋します。');

  const ogTitle = report.meta.ogTitle || report.meta.title || host;
  const ogDesc =
    report.meta.ogDescription ||
    report.meta.description ||
    'og:description 未設定（SNS共有時に説明文が表示されない場合があります）';

  const embeddedImage = report.sharedImageOmitted || /^data:/i.test(rawOgImage?.trim() ?? '');
  const ogImageStatusNote = embeddedImage
    ? 'og:image に画像データが埋め込まれています。共有先が画像を取得できるよう、公開画像の絶対URLを指定してください。'
    : !rawOgImage
    ? 'og:image 未設定（画像なしの簡易リンクになります）'
    : !isAbsoluteOgImage
      ? `画像のURL指定（${(rawOgImage ?? '').slice(0, 160)}）のため、X・LINE等で画像が表示されない可能性があります`
      : skipImageLoad
        ? 'サンプル／仮ドメインURLのため画像読み込みを省略しています（絶対URL形式は有効）'
        : needsImageRequest
          ? '画像URLの指定を確認しました。画像を読み込むと、この端末から画像の配信元に接続します。'
          : imageFailed
            ? '画像URLの読み込みに失敗しました（404・ホットリンク制限等をご確認ください）'
            : null;

  return (
    <section
      id="section-preview"
      className="print-avoid-break scroll-mt-20 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
    >
      <div className="print-keep-with-next border-b border-slate-200/80 px-6 py-4.5">
        <h2 className="text-[16.5px] font-bold text-slate-900">
          検索結果・SNS共有での見え方プレビュー
        </h2>
        <p className="mt-0.5 text-[13px] text-slate-600">
          現在の <TermTooltip termId="title-tag">titleタグ</TermTooltip>・
          <TermTooltip termId="meta-description">meta description</TermTooltip>・
          <TermTooltip termId="ogp">OGP</TermTooltip> から作った表示例です。実際の見出し・抜粋・画像は検索語や共有先によって変わります。
        </p>
      </div>

      <div className="print-grid-2 grid grid-cols-1 divide-y divide-slate-200/80 lg:grid-cols-2 lg:divide-x lg:divide-y-0 print:divide-x print:divide-y-0">
        {/* Left: Google Search Snippet Preview */}
        <div className="p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs text-slate-500 print:text-[11px]">
              <span className="whitespace-nowrap font-semibold text-slate-700">Google検索での表示イメージ</span>
              <span className="whitespace-nowrap font-mono tabular-nums">
                title {report.meta.titleLength}文字 · desc {report.meta.descriptionLength}文字
              </span>
            </div>

            <div className="mt-3.5 rounded-lg border border-slate-200/80 bg-[#FAFBFD] p-4.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500">
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-slate-800">{host}</div>
                  <div className="truncate text-[11px] text-slate-500">{trail}</div>
                </div>
              </div>

              <div
                className={`mt-2 text-[17px] font-medium leading-snug line-clamp-2 ${
                  report.meta.title ? 'text-[#1A0DAB]' : 'text-red-700'
                }`}
              >
                {displayTitle}
              </div>

              <p
                className={`mt-1.5 text-[13px] leading-[1.6] line-clamp-2 ${
                  report.meta.description ? 'text-slate-600' : 'text-slate-400 italic'
                }`}
              >
                {displayDescription}
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-500 leading-relaxed">
            {!report.meta.title ? (
              <span className="font-medium text-red-700">
                <RichGlossaryText text="titleタグが空です。検索結果で内容が伝わらないため最優先で設定してください。" />
              </span>
            ) : titleTooLong ? (
              <span className="font-medium text-amber-700">
                <RichGlossaryText text="タイトルはCrawlLensの編集目安（10〜65文字）を超えています。読者に伝えたい語句を前半に置けるか確認してください。" />
              </span>
            ) : titleNearLimit ? (
              <span>
                <RichGlossaryText text="タイトルはCrawlLensの編集目安に収まっています。表示できる長さは端末の幅によります。" />
              </span>
            ) : !report.meta.description ? (
              <span>
                <RichGlossaryText text="説明文は未設定です。Googleは本文から抜粋を作ることがあります。" />
              </span>
            ) : (
              <span>タイトルと説明文を使って表示例を作りました。</span>
            )}
          </div>
        </div>

        {/* Right: OGP / SNS Share Card Preview */}
        <div className="p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-700">
                SNS・チャット共有カード（<TermTooltip termId="ogp">OGP</TermTooltip>）
              </span>
              <span className="font-mono">
                {report.meta.twitterCard ?? 'card未指定'}
              </span>
            </div>

            <div className="mt-3.5 overflow-hidden rounded-lg border border-slate-200/90 bg-white">
              <div className="relative flex h-36 w-full items-center justify-center overflow-hidden bg-slate-100/90">
                {safeOgImage && !imageFailed ? (
                  <img
                    src={safeOgImage}
                    alt={`${ogTitle} のOGP画像プレビュー`}
                    referrerPolicy="no-referrer"
                    onError={() => setImageFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center px-5 text-center">
                    <ImageOff className="h-5 w-5 text-slate-400" aria-hidden="true" />
                    <span className="mt-1.5 text-xs font-medium text-slate-500">
                      {needsImageRequest ? '画像URLを確認済み' : rawOgImage && isAbsoluteOgImage && skipImageLoad
                        ? 'OGP画像設定済（サンプル／仮URL）'
                        : 'OGP画像プレビューなし'}
                    </span>
                    {needsImageRequest && imageUrl && (
                      <button
                        type="button"
                        className="print-hidden mt-2 text-xs font-semibold text-blue-700 underline underline-offset-4"
                        onClick={() => setRequestedImage({ reportId: report.id, url: imageUrl })}
                      >
                        配信元から画像を読み込む
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="border-t border-slate-200/80 bg-[#FAFBFD] px-4 py-3">
                <div className="truncate font-mono text-[11px] text-slate-500">{host}</div>
                <div className="mt-0.5 line-clamp-1 text-[13.5px] font-semibold text-slate-900">
                  {ogTitle}
                </div>
                <div className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {ogDesc}
                </div>
              </div>
            </div>
          </div>

          <div className="text-xs leading-relaxed text-slate-500">
            {ogImageStatusNote ? (
              <span
                className={
                  !rawOgImage || !isAbsoluteOgImage || imageFailed
                    ? 'font-medium text-amber-700'
                    : 'text-slate-500'
                }
              >
                <RichGlossaryText text={ogImageStatusNote} />
              </span>
            ) : (
              <span>OGP画像・タイトル・説明文が正しく設定されています。</span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
