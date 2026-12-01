import type { BotDetailedGuide } from './types.ts';

export function pageMetadata(baseUrl: string, guide?: BotDetailedGuide) {
  return {
    url: guide ? baseUrl + '?bot=' + encodeURIComponent(guide.slug) : baseUrl,
    title: guide ? guide.userAgent + ' の役割と robots.txt の設定 | CrawlLens' : 'CrawlLens — 無料SEO・AI検索クローラー技術チェッカー',
    description: guide?.oneLineSummary ?? '公開URLや貼り付けたHTMLから、検索の基本設定、robots.txtの指定、初期本文、構造化データを確認する技術診断ツールです。',
  };
}
