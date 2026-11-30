import type { OfficialCitation, SeoCheckItem, SeoCheckRationale } from './types.ts';

const CITATIONS = {
  httpsDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: 'HTTPS でサイトを保護する',
    section: 'クロールとインデックス登録 / セキュリティ',
    quote:
      'Google はすべてのウェブサイトに対して HTTPS による通信の暗号化を強く推奨しており、HTTPS であることは検索ランキングのシグナルの1つとしても使われています。',
    url: 'https://developers.google.com/search/docs/crawling-indexing/https',
  },
  sqegTrust: {
    sourceType: 'quality-guidelines',
    sourceLabel: 'Google 検索品質評価ガイドライン',
    title: 'Search Quality Evaluator Guidelines（一般ガイドライン）',
    section: 'Section 3.4 / E-E-A-T（Trust：信頼性）',
    quote:
      '信頼性（Trust）は E-E-A-T の中心に位置する最重要の要素です。通信の安全性やユーザー保護が不十分なサイトは、他の面が良くても信頼できるページとは評価されません。',
    url: 'https://guidelines.raterhub.com/searchqualityevaluatorguidelines.pdf',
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
      'nosnippet や max-snippet:0 を指定すると、検索結果での本文抜粋（スニペット）だけでなく、Google 検索上の AI Overviews（AI による概要）などでも本文が引用・表示されなくなります。',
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
  sqegTitleMc: {
    sourceType: 'quality-guidelines',
    sourceLabel: 'Google 検索品質評価ガイドライン',
    title: 'Search Quality Evaluator Guidelines（一般ガイドライン）',
    section: 'Section 2.4 / Main Content（メインコンテンツとタイトルの整合性）',
    quote:
      'ページのタイトルはメインコンテンツ（MC）の主題を正確かつ分かりやすく示していることが求められます。中身と噛み合わないタイトルは利用者の期待を裏切ります。',
    url: 'https://guidelines.raterhub.com/searchqualityevaluatorguidelines.pdf',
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
    section: 'Section 2.4 & 4.2 / ページ構成とメインコンテンツの明確さ',
    quote:
      '高品質なページは、開いた瞬間にメインコンテンツ（MC）の主題と目的が伝わるように見出しやレイアウトが整理されています。',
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
      'ページ品質の評価では、ヘッダーやメニューなどの補助要素（SC）ではなく、ページ本来の目的を果たすメインコンテンツ（MC）が中心になります。本文が正しく読み込めないページは低評価の要因になります。',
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
  sqegNeedsMet: {
    sourceType: 'quality-guidelines',
    sourceLabel: 'Google 検索品質評価ガイドライン',
    title: 'Search Quality Evaluator Guidelines（一般ガイドライン）',
    section: 'Section 12 / Needs Met（検索意図の充足と結果の分かりやすさ）',
    quote:
      '検索結果に表示されるタイトルと説明文がページの要点を的確に示していると、利用者は自分の知りたいことが載っているかを迷わず判断できます。',
    url: 'https://guidelines.raterhub.com/searchqualityevaluatorguidelines.pdf',
  },
  canonicalDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: 'rel="canonical" とその他の手法を使用して正規 URL を指定する',
    section: '正規化のベスト プラクティス',
    quote:
      'rel="canonical" には相対パスではなく https:// から始まる絶対 URL を指定することが推奨されています。ページ自身を指す自己参照 canonical を書いておくと、パラメータ付き URL との重複を防ぎ代表 URL を伝えやすくなります。',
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
    sourceLabel: 'HTML 標準仕様（MDN / W3C）',
    title: 'HTML lang グローバル属性と多言語ドキュメントの扱い',
    section: 'アクセシビリティ・翻訳・文字表示の基本仕様',
    quote:
      'Google 検索自体は <html lang> ではなくページ本文のテキストから言語を自動判定しますが、スクリーンリーダーの読み上げ音声・ブラウザ翻訳・日本語フォントの適切な選択のために <html lang="ja"> を明記するのが HTML の基本作法です。',
    url: 'https://developer.mozilla.org/ja/docs/Web/HTML/Global_attributes/lang',
  },
  discoverDocs: {
    sourceType: 'google-docs',
    sourceLabel: 'Google 検索セントラル公式ドキュメント',
    title: 'Discover とウェブコンテンツ',
    section: '魅力的な画像とメタデータの最適化',
    quote:
      '鮮明で大きなプレビュー画像と内容を正直に表すタイトル・説明文を整えておくと、Google Discover や各種共有面で読者の目に留まりやすくなります。',
    url: 'https://developers.google.com/search/docs/appearance/google-discover',
  },
  ogpSpec: {
    sourceType: 'web-spec',
    sourceLabel: 'Open Graph Protocol 公式仕様',
    title: 'The Open Graph protocol',
    section: 'Basic Metadata（og:title / og:description / og:image）',
    quote:
      'X・LINE・Slack などでURL共有時のリンクカードを正しく表示するには og:title・og:description・og:image の指定が必要で、og:image は外部から直接取得できる絶対 URL（https://〜）で指定するのが原則です。',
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
  sqegWhoCreated: {
    sourceType: 'quality-guidelines',
    sourceLabel: 'Google 検索品質評価ガイドライン',
    title: 'Search Quality Evaluator Guidelines（一般ガイドライン）',
    section: 'Section 2.5 / サイト運営者・コンテンツ作成者の明示（E-E-A-T）',
    quote:
      '誰がサイトを運営し、誰が記事を作成・更新しているかをはっきり示すことは、ページの信頼性（Trust）や専門性を判断する大切な手がかりになります。',
    url: 'https://guidelines.raterhub.com/searchqualityevaluatorguidelines.pdf',
  },
} satisfies Record<string, OfficialCitation>;

export function getSeoCheckRationale(item: SeoCheckItem): SeoCheckRationale {
  const { id, status, observed } = item;

  switch (id) {
    case 'https':
      return {
        checkId: id,
        status,
        verdictSummary:
          status === 'pass'
            ? '最終到達 URL が https:// で配信されているため「OK（pass）」と判定しました。'
            : '最終到達 URL が暗号化されていない http:// のまま配信されているため「要対応（fail）」と判定しました。',
        criteriaRule: '最終到達 URL が https:// なら OK、http:// のままなら要対応',
        detailedExplanation:
          status === 'pass'
            ? '通信が暗号化されており、Google が推奨する基本セキュリティ要件を満たしています。ブラウザに「保護されていない通信」という警告も出ないため、初めて訪れた人にも安心してもらえます。'
            : 'http:// のままだと通信内容が盗み見られたり改ざんされるリスクがあり、多くのブラウザで警告が出て離脱の原因になります。サーバー側で常時 HTTPS 化し、http:// へのアクセスは https:// へ自動転送（301リダイレクト）するのが基本です。',
        citations: [CITATIONS.httpsDocs, CITATIONS.sqegTrust],
      };

    case 'indexability': {
      const isSnippetRestrict = /nosnippet|max-snippet/i.test(observed);
      const isAiBotMeta = /oai-searchbot|perplexitybot|gptbot|claudebot|google-extended/i.test(observed);
      return {
        checkId: id,
        status,
        verdictSummary:
          status === 'fail'
            ? 'HTML の meta robots（または HTTP ヘッダーの X-Robots-Tag）に noindex / none が含まれており、検索結果から除外される設定のため「要対応（fail）」と判定しました。'
            : status === 'warn'
              ? isSnippetRestrict
                ? '検索登録自体は許可されていますが、nosnippet / max-snippet:0 により検索結果や AI 概要での本文抜粋が制限されているため「確認推奨（warn）」と判定しました。'
                : isAiBotMeta
                  ? 'Google などの通常検索は許可されていますが、特定の AI ボット宛てメタタグに noindex が設定されているため「確認推奨（warn）」と判定しました。'
                  : '検索表示や抜粋を制限するメタ指定が検出されたため「確認推奨（warn）」と判定しました。'
              : 'meta robots・googlebot・X-Robots-Tag のいずれにも検索拒否（noindex）や抜粋禁止の指定がないため「OK（pass）」と判定しました。',
        criteriaRule:
          'robots / googlebot / X-Robots-Tag に noindex・none があれば要対応、nosnippet・max-snippet:0 や AI ボット別 noindex があれば確認推奨、それ以外は OK',
        detailedExplanation:
          status === 'fail'
            ? 'noindex は「このページを検索結果に出さないでほしい」という非常に強い指示です。テスト公開時の設定を消し忘れたまま本番公開してしまい、Google 検索にも AI 検索にも一切出なくなってしまうケースがよくあります。'
            : status === 'warn'
              ? 'あえて本文の抜粋や特定の AI ボットを制限しているなら問題ありません。ただ、CMS やテンプレートの初期設定で気づかないうちに付いていることも多いので、意図どおりか一度確認しておくと安心です。'
              : 'ページ単位の検索除外設定はなく、検索エンジンや AI 検索が内容をそのまま登録・紹介できる状態です。',
        citations: [CITATIONS.noindexDocs, CITATIONS.robotsMetaDocs],
      };
    }

    case 'title': {
      const charMatch = observed.match(/(\d+)文字/);
      const observedLength = charMatch ? Number(charMatch[1]) : null;
      const isTooLong = observedLength !== null && observedLength > 65;
      const isTooShort = observedLength !== null && observedLength < 10;
      return {
        checkId: id,
        status,
        verdictSummary:
          status === 'fail'
            ? 'HTML 内に <title> タグが存在しないか空のため「要対応（fail）」と判定しました。'
            : status === 'warn'
              ? isTooLong
                ? '<title> タグは設定されていますが 65 文字を超えており、検索結果で後半が省略・自動書き換えされやすいため「確認推奨（warn）」と判定しました。'
                : isTooShort
                  ? '<title> タグは設定されていますが 10 文字未満と短く、ページ固有の内容が検索結果上で伝わりにくいため「確認推奨（warn）」と判定しました。'
                  : '<title> タグの文字数が目安（10〜65文字）の範囲外のため「確認推奨（warn）」と判定しました。'
              : '<title> タグが設定されており、検索結果で主題が伝わりやすい目安範囲（10〜65文字）に収まっているため「OK（pass）」と判定しました。',
        criteriaRule: '<title> 未設定は要対応、10〜65文字なら OK、10文字未満または66文字以上は確認推奨',
        detailedExplanation:
          'Google 検索で表示されるタイトルは、読者が「この記事を開こう」と決める一番の判断材料です。Google 公式は厳密な文字数制限を設けていませんが、「ホーム」「My App」のように短すぎたり長すぎたりすると、検索側で勝手に書き換えられたりクリックされにくくなります。',
        citations: [CITATIONS.titleLinkDocs, CITATIONS.sqegTitleMc],
      };
    }

    case 'h1':
      return {
        checkId: id,
        status,
        verdictSummary:
          status === 'fail'
            ? 'ページ内に主見出しとなる <h1> タグが 1 つも見つからなかったため「要対応（fail）」と判定しました。'
            : status === 'warn'
              ? '<h1> タグが複数見つかり、ページのいちばん大きな主題が分散しているため「確認推奨（warn）」と判定しました。'
              : 'ページの主題を示す <h1> タグが 1 つに整理されているため「OK（pass）」と判定しました。',
        criteriaRule: '<h1> が 1 個なら OK、0 個なら要対応、2 個以上なら確認推奨',
        detailedExplanation:
          'Google は <h1> が複数あっても技術エラーにはしませんが、<h1> がゼロだったりロゴ画像だけに <h1> を使っていたりすると、検索ボットも AI も「結局何のページなのか」をつかみづらくなります。ページの主題に <h1> を1つ置き、その下に H2・H3 で章立てすると、人間にもロボットにも読みやすくなります。',
        citations: [CITATIONS.seoStarterHeadings, CITATIONS.sqegMcOrganization],
      };

    case 'no-js-text':
      return {
        checkId: id,
        status,
        verdictSummary:
          status === 'fail'
            ? 'ヘッダーやメニューを除いた初期 HTML のメイン本文が極端に少なく、JavaScript で後から描画される SPA 構造が疑われるため「要対応（fail）」と判定しました。'
            : status === 'warn'
              ? 'SPA の空シェルは検出されませんでしたが、初期 HTML 内のメイン本文が 120 文字未満と少なめのため「確認推奨（warn）」と判定しました。'
              : 'JavaScript を動かさない初期 HTML の段階で、ヘッダー等を除いたメイン本文が 120 文字以上しっかり読み取れたため「OK（pass）」と判定しました。',
        criteriaRule:
          'SPA構造の兆候があり初期HTML全体<140文字またはメイン本文<80文字なら要対応、メイン本文120文字以上なら OK、それ未満は確認推奨',
        detailedExplanation:
          'Googlebot は JavaScript の描画を後回しにするため反映が遅れることがあり、さらに多くの AI 検索ボットはそもそも JavaScript を動かさず最初の HTML だけを読みます。バイブコーディングで作ったサイトほど初期 HTML が空になりやすいので、大切な紹介文だけでも最初から HTML に出しておくと大きく改善します。',
        citations: [CITATIONS.jsSeoDocs, CITATIONS.sqegMainContent],
      };

    case 'description': {
      const isMissing = observed === '未設定';
      return {
        checkId: id,
        status,
        verdictSummary:
          status === 'pass'
            ? 'meta description が設定されており、検索結果の説明文として読みやすい長さ（50〜170文字）に収まっているため「OK（pass）」と判定しました。'
            : isMissing
              ? 'meta description が未設定のため「確認推奨（warn）」と判定しました（必須エラーではありません）。'
              : 'meta description は設定されていますが、目安（50〜170文字）より短すぎるか長すぎるため「確認推奨（warn）」と判定しました。',
        criteriaRule: '50〜170文字なら OK、未設定・50文字未満・171文字以上は確認推奨（推奨項目）',
        detailedExplanation:
          'meta description 自体は検索順位を直接上げる要素ではありませんが、検索結果の下に表示される紹介文として読者のクリックを後押しします。未設定でも致命的な不具合ではないため「要対応」ではなく「確認推奨」としています。',
        citations: [CITATIONS.snippetDocs, CITATIONS.sqegNeedsMet],
      };
    }

    case 'canonical': {
      const isMismatch = observed.includes('別URLを指定中');
      const isRelative = observed.includes('相対パス');
      return {
        checkId: id,
        status,
        verdictSummary:
          status === 'pass'
            ? 'https:// から始まる絶対 URL で、このページ自身を代表 URL（自己参照 canonical）として正しく指定しているため「OK（pass）」と判定しました。'
            : isMismatch
              ? '診断対象 URL とは異なる別 URL が canonical に指定されているため「確認推奨（warn）」と判定しました。'
              : isRelative
                ? 'canonical が相対パスまたは不正な形式で書かれており、クローラーが誤解釈する恐れがあるため「確認推奨（warn）」と判定しました。'
                : '<link rel="canonical"> が未設定のため「確認推奨（warn）」と判定しました。',
        criteriaRule:
          '絶対URLかつ診断最終URLと一致すれば OK、未設定・相対パス・別URL指定はいずれも確認推奨',
        detailedExplanation:
          isMismatch
            ? '別の URL を canonical に指定すると、「このページではなく指定先の URL を代表として検索に出してほしい」という強い合図になります。重複ページをまとめる意図がある場合を除き、別ページのコードをコピペしたミスだと、このページ自体が検索結果から外れてしまいます。'
            : 'SNS 広告の計測パラメータ（?utm_source=... など）が付いた URL が拡散されても、ページ自身を指す canonical を絶対 URL で書いておけば、検索評価がバラけず本来の URL に集まります。',
        citations: [CITATIONS.canonicalDocs],
      };
    }

    case 'lang-viewport':
      return {
        checkId: id,
        status,
        verdictSummary:
          status === 'pass'
            ? '<html lang="..."> による言語宣言と <meta name="viewport"> によるスマホ画面対応の両方が揃っているため「OK（pass）」と判定しました。'
            : '<html lang> または <meta name="viewport"> のいずれか（または両方）が未設定のため「確認推奨（warn）」と判定しました。',
        criteriaRule: 'html[lang] と meta[name="viewport"] の両方が設定されていれば OK、欠けていれば確認推奨',
        detailedExplanation:
          'Google は現在スマホ版ページを基準に評価するため、スマホ幅に合わせる viewport 指定は欠かせません。また <html lang="ja"> は Google の順位要因ではありませんが、読み上げソフトやブラウザ翻訳・日本語フォントが正しく動くための大切な基本設定です。',
        citations: [CITATIONS.mobileFirstDocs, CITATIONS.htmlLangSpec],
      };

    case 'ogp': {
      const isRelativeImg = observed.includes('相対パス');
      return {
        checkId: id,
        status,
        verdictSummary:
          status === 'pass'
            ? 'og:title・og:description・絶対 URL の og:image がすべて揃っているため「OK（pass）」と判定しました。'
            : isRelativeImg
              ? 'og:image が相対パスで書かれており、SNS やチャットでURLを共有したときに画像が表示されない恐れがあるため「確認推奨（warn）」と判定しました。'
              : 'og:title・og:description・og:image の一部またはすべてが未設定のため「確認推奨（warn）」と判定しました。',
        criteriaRule:
          'og:title・og:description・https:// 形式の og:image がすべて揃っていれば OK、欠落や相対パス指定は確認推奨',
        detailedExplanation:
          'OGP タグは検索順位を直接変えるものではありませんが、X・LINE・Slack などでURLを貼ったときに出る「カード画像と紹介文」を決めます。og:image を `/og.png` のような相対パスにすると画像が出ないSNSが多いため、必ず `https://...` から始まる完全なURLで指定します。',
        citations: [CITATIONS.discoverDocs, CITATIONS.ogpSpec],
      };
    }

    case 'structured-data':
      return {
        checkId: id,
        status,
        verdictSummary:
          status === 'fail'
            ? 'ページ内の JSON-LD（application/ld+json）に構文エラーが含まれており、検索エンジンが読み取れない状態のため「要対応（fail）」と判定しました。'
            : status === 'pass'
              ? '構文エラーのない有効な Schema.org JSON-LD が検出されたため「OK（pass）」と判定しました。'
              : 'JSON-LD 構造化データが未検出のため「確認推奨（warn）」と判定しました（必須項目ではありません）。',
        criteriaRule:
          'JSON-LD が1件以上あり全件有効なら OK、構文エラーを含む場合は要対応、未検出は確認推奨',
        detailedExplanation:
          status === 'fail'
            ? 'カンマの過不足や引用符の閉じ忘れが1か所あるだけで、その JSON-LD ブロック全体が無効になってしまいます。修正コード生成タブや Google のリッチリザルトテストで構文を整えてください。'
            : 'JSON-LD は、記事の著者・更新日（Article）や運営会社（Organization）、商品価格（Product）などを検索エンジンや AI に誤解なく伝えるための「裏側の名札」です。未設定でもすぐ困るわけではありませんが、整えると信頼性や見栄えの面でプラスに働きます。',
        citations: [CITATIONS.structuredDataDocs, CITATIONS.sqegWhoCreated],
      };

    default:
      return {
        checkId: id,
        status,
        verdictSummary: `現在の設定値（${observed}）に基づき判定しました。`,
        criteriaRule: '公開されているHTML・HTTPヘッダーの技術仕様に基づいて判定',
        detailedExplanation: item.guidance,
        citations: [CITATIONS.seoStarterHeadings],
      };
  }
}
