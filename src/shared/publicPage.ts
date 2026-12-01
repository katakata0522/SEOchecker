import { load } from 'cheerio';
import { BOT_DETAILED_GUIDES } from './botGuides.ts';
import { pageMetadata } from './pageMetadata.ts';
import type { BotDetailedGuide } from './types.ts';

export function renderPublicPage(template: string, origin: string, guide?: BotDetailedGuide): string {
  const $ = load(template);
  const { url, title, description } = pageMetadata(origin + '/', guide);
  $('html').attr('data-site-origin', new URL(origin).origin);
  $('title').text(title);
  $('<link rel="canonical">').attr('href', url).appendTo('head');
  $('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]').attr('content', description);
  $('meta[property="og:title"], meta[name="twitter:title"]').attr('content', title);
  $('<meta property="og:url">').attr('content', url).appendTo('head');
  $('meta[property="og:image"], meta[name="twitter:image"]').attr('content', origin + '/og-image.jpg');
  if (guide) {
    $('#crawllens-app-schema').attr('type', 'application/json');
    const main = $('<main>').append($('<h1>').text(guide.userAgent + ' の役割と設定'));
    for (const [heading, content] of [
      ['役割', guide.whatIsIt], ['取得と利用の仕組み', guide.howItWorksPlain],
      ['許可を指定した場合', guide.whatHappensIfAllowed], ['拒否を指定した場合', guide.whatHappensIfBlocked],
    ]) main.append($('<h2>').text(heading), $('<p>').text(content));
    main.append($('<h2>').text('新規ファイル用の設定例'), $('<p>').text('既存ファイルを編集する場合は全文を入力し、共通の除外と個別の例外を引き継いでください。'), $('<pre>').text(guide.robotsAllowSnippet), $('<pre>').text(guide.robotsDisallowSnippet));
    main.append($('<a>').attr('href', guide.officialDocUrl).text(guide.officialDocTitle));
    $('#root').empty().append(main);
  } else {
    const list = $('<ul>');
    for (const entry of BOT_DETAILED_GUIDES) list.append($('<li>').append($('<a>').attr('href', '?bot=' + entry.slug).text(entry.userAgent + ' の解説')));
    $('#root main').append($('<h2>').text('ボット別の解説'), list);
  }
  return $.html();
}
