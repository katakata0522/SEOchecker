import type { OfficialCitation, SeoCheckItem, SeoCheckRationale } from './types.ts';

const CITATIONS = {
  httpsDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: 'Google 検索でのページ エクスペリエンス',
    section: 'ページが HTTPS で配信されているか',
    quote:
      'Google はページ体験の点検項目として、安全な HTTPS 接続で提供しているかを挙げています。',
    url: 'https://developers.google.com/search/docs/appearance/page-experience',
  },
  noindexDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: 'noindex を使用して検索インデックス登録をブロックする',
    section: 'クロールとインデックス登録',
    quote:
      'ページに noindex の指示が含まれていると、他のサイトからリンクされていても Googlebot がそれを読み取った段階で検索結果から完全に除外されます。',
    url: 'https://developers.google.com/search/docs/crawling-indexing/block-indexing',
  },
  robotsMetaDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: 'robots メタタグ、data-nosnippet、X-Robots-Tag の仕様',
    section: '有効なインデックス登録・表示ルール',
    quote:
      'Googleは検索登録を制御するnoindex、本文の抜粋を制御するnosnippet、画像プレビューの大きさを制御するmax-image-previewを別々の指示として定義しています。',
    url: 'https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag',
  },
  titleLinkDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: 'Google 検索でのタイトルリンクに影響を与える',
    section: 'タイトルリンクのベスト プラクティス',
    quote:
      'すべてのページに固有の <title> 要素を書き、内容を簡潔かつ具体的に示すことが推奨されています。曖昧すぎる・短すぎる・長すぎるタイトルは、Google 側で自動書き換えされることがあります。',
    url: 'https://developers.google.com/search/docs/appearance/title-link',
  },
  seoStarterHeadings: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: '検索エンジン最適化（SEO）スターター ガイド',
    section: 'コンテンツを整理する / 見出しの活用',
    quote:
      '意味のある見出しでページのトピックを整理しておくと、訪問者だけでなく検索エンジンも構造と主題をつかみやすくなります。また、ページの主見出し（H1）はタイトルリンク生成の参考にも使われます。',
    url: 'https://developers.google.com/search/docs/fundamentals/seo-starter-guide',
  },
  sqegMcOrganization: {
    sourceType: 'quality-guidelines',
    sourceLabel: 'Google 検索品質評価ガイドライン',
    title: 'Search Quality Evaluator Guidelines（一般ガイドライン）',
    section: 'Section 2.4 / ページの主なコンテンツの理解',
    quote:
      'この節は評価者がページの主なコンテンツを見分けるための背景資料です。H1 の個数や本文の文字数は定めていません。',
    url: 'https://guidelines.raterhub.com/searchqualityevaluatorguidelines.pdf',
  },
  jsSeoDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: 'JavaScript SEO の基本を理解する',
    section: 'Google 検索による JavaScript の処理（クロール・レンダリング・インデックス）',
    quote:
      'Googlebot は最初の HTML を読み込んだあと、JavaScript の描画を別の待機列で処理します。サーバーサイドレンダリング（SSR）や静的レンダリングを使うと、最初から本文を届けられ描画遅延や読み漏れを防げます。',
    url: 'https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics',
  },
  sqegMainContent: {
    sourceType: 'quality-guidelines',
    sourceLabel: 'Google 検索品質評価ガイドライン',
    title: 'Search Quality Evaluator Guidelines（一般ガイドライン）',
    section: 'Section 2.4 / Main Content（MC）と Supplementary Content（SC）の区別',
    quote:
      '評価者向けのこの節では、ページの目的に直接役立つ内容をメインコンテンツと説明しています。本文量を点数に換算する規則は示していません。',
    url: 'https://guidelines.raterhub.com/searchqualityevaluatorguidelines.pdf',
  },
  snippetDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: 'スニペットとメタディスクリプションを管理する',
    section: '良質なメタディスクリプションを作成するためのベスト プラクティス',
    quote:
      'meta description は検索順位を直接決める要因ではありませんが、本文の切り抜きより分かりやすく内容を要約できている場合、検索結果の説明文（スニペット）として採用されクリックの判断材料になります。',
    url: 'https://developers.google.com/search/docs/appearance/snippet',
  },
  canonicalDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: 'rel="canonical" とその他の手法を使用して正規 URL を指定する',
    section: '正規化のベスト プラクティス',
    quote:
      'Googleは正規URLを明示する際に絶対URLを推奨しています。重複ページがある場合は別のURLを代表として指定できます。',
    url: 'https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls',
  },
  mobileFirstDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: 'モバイル サイトとモバイルファースト インデックスに関するベスト プラクティス',
    section: 'モバイルファースト インデックスとレスポンシブ設計',
    quote:
      'Google は主にスマートフォン版のページ内容を基準にインデックス登録と評価を行います。レスポンシブ Web デザインでは適切な viewport メタタグを設定することが基本です。',
    url: 'https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing',
  },
  htmlLangSpec: {
    sourceType: 'web-spec',
    sourceLabel: 'WHATWG HTML Standard',
    title: 'HTML lang グローバル属性と多言語ドキュメントの扱い',
    section: 'アクセシビリティ・翻訳・文字表示の基本仕様',
    quote:
      'lang 属性は要素の内容の言語を宣言するために使用します。読み上げの言語選択などに利用されます。',
    url: 'https://html.spec.whatwg.org/multipage/dom.html#the-lang-and-xml:lang-attributes',
  },
  ogpSpec: {
    sourceType: 'web-spec',
    sourceLabel: 'Open Graph Protocol 公式仕様',
    title: 'The Open Graph protocol',
    section: 'Basic Metadata / Optional Metadata',
    quote:
      '基本4項目は og:title・og:type・og:image・og:url です。og:description は任意のメタデータに含まれます。',
    url: 'https://ogp.me/',
  },
  structuredDataDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: '構造化データの仕組みについて',
    section: 'サポートされている形式（JSON-LD 推奨）とガイドライン',
    quote:
      'Google はページの意味を正確に伝える構造化データとして、実装や保守がしやすい JSON-LD 形式を推奨しています。JSON に構文エラーがあるとブロック全体が読み取られません。',
    url: 'https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data',
  },
} satisfies Record<string, OfficialCitation>;

// The observation comes from the analyzer. Sources explain the underlying concept;
// numeric thresholds are editorial choices made by CrawlLens.
const criteria: Record<string, [string, OfficialCitation[]]> = {
  https: ['URL診断で取得した最終URLの通信方式を確認します。貼り付け時は未計測です。', [CITATIONS.httpsDocs]],
  indexability: ['noindex と none は指示全体が一致した場合に判定します。診断時点の掲載期限、個別ボットの指示、画像、本文抜粋はそれぞれ対象を区別します。', [CITATIONS.noindexDocs, CITATIONS.robotsMetaDocs]],
  title: ['10〜65文字はCrawlLensの編集目安です。Google が表示する長さは端末の幅などで変わります。', [CITATIONS.titleLinkDocs]],
  h1: ['H1の個数と、文字や代替テキストを持つ見出しを数えます。個数による検索順位の評価は行いません。', [CITATIONS.seoStarterHeadings, CITATIONS.sqegMcOrganization]],
  'no-js-text': ['初期HTMLから重複と非表示要素を除いて数えます。120文字はCrawlLensの目安です。外部CSSや各社の実際の描画は未計測です。', [CITATIONS.jsSeoDocs, CITATIONS.sqegMainContent]],
  description: ['50〜170文字はCrawlLensの編集目安です。実際の抜粋はページ本文や端末幅によって変わります。', [CITATIONS.snippetDocs]],
  canonical: ['headとHTTP Linkの宣言位置・指定先の一致、複数の宣言の競合を確認します。末尾のスラッシュやクエリも比較します。', [CITATIONS.canonicalDocs]],
  'lang-viewport': ['lang の宣言と端末幅の viewport 指定を個別に確認します。画面レイアウトや言語の適切さは個別に確認してください。', [CITATIONS.htmlLangSpec, CITATIONS.mobileFirstDocs]],
  ogp: ['Open Graph の基本4項目を調べます。説明文は任意で、共有先でのカード表示は各サービスが決めます。', [CITATIONS.ogpSpec]],
  'structured-data': ['JSON-LDの構文・Schema.orgの型を確認し、Microdata・RDFaの記述も別に表示します。型別の必須属性や拡張表示の適格性は未検証です。', [CITATIONS.structuredDataDocs]],
};

export function getSeoCheckRationale(item: SeoCheckItem): SeoCheckRationale {
  const [criteriaRule, citations] = criteria[item.id] ?? ['取得した設定値を表示します。', []];
  const label = {pass: 'OK（pass）', warn: '確認推奨（warn）', fail: '要対応（fail）', info: '参考情報'}[item.status];
  return { checkId: item.id, status: item.status, verdictSummary: label + '　' + item.observed,
    criteriaRule, detailedExplanation: item.guidance || criteriaRule, citations };
}
