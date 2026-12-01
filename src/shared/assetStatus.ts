import type { AssetState, LlmsTxtAnalysis, SitemapAnalysis } from './types.ts';

export function assetState(asset: { found: boolean; httpStatus: number | null; state?: AssetState }, manual = false): AssetState {
  if (asset.state) return asset.state;
  if (asset.found) return 'found';
  if (manual) return 'unmeasured';
  return asset.httpStatus === 404 || asset.httpStatus === 410 ? 'missing' : 'unknown';
}

export const assetLabels: Record<AssetState, string> = {
  found: '検出', missing: '確認先に見つからず', unknown: '取得不能・判定保留', unmeasured: '未計測', invalid: '形式を確認',
};

export function llmsLabel(asset: LlmsTxtAnalysis, manual = false): string {
  return assetLabels[assetState(asset, manual)];
}

export function sitemapLabel(asset: SitemapAnalysis, manual = false): string {
  const state = assetState(asset, manual);
  const coverage = asset.declaredCount && asset.declaredCount > 1 ? ' / 指定' + asset.declaredCount + '件中' + asset.checkedCount + '件を確認' : '';
  const label = state !== 'found' ? assetLabels[state] : asset.sitemapEntryCount === undefined
    ? '検出（旧集計 loc ' + asset.urlEntryCount + '件）'
    : 'ページURL ' + asset.urlEntryCount + '件・子サイトマップ ' + asset.sitemapEntryCount + '件';
  return label + coverage + (asset.incomplete ? '（一部未確認）' : '');
}
