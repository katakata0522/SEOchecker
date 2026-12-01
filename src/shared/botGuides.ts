import { BOT_DEFINITIONS } from './robotsParser.ts';
import type { BotDefinition, BotDetailedGuide } from './types.ts';

export const BOT_DETAILED_GUIDES: BotDetailedGuide[] = [
  {
    slug: 'googlebot',
    userAgent: 'Googlebot',
    oneLineSummary: 'Google検索や検索画面の「AIによる概要（AI Overviews）」にサイトを載せるための基本クローラー',
    defaultPolicyBadge: 'allow-recommended',
    defaultPolicyLabel: 'Googleに巡回してほしいページは許可',
    whatIsIt:
      'Google検索の索引（インデックス）を作るために、世界中のWebページを読みにくる公式ロボットです。通常の検索結果だけでなく、検索画面の上に出る「AI Overviews（AIによる概要）」も、この Googlebot が読み取ったページ情報をもとに表示されます。',
    howItWorksPlain:
      'Googlebotはrobots.txtを確認してからページを取得します。GoogleはHTMLの処理後にJavaScriptを実行することもあります。',
    whatHappensIfAllowed:
      'Googleがページを取得して検索登録を検討できます。登録やAIによる概要への掲載は個別に決まります。',
    whatHappensIfBlocked:
      'Googlebotは対象の本文を取得できません。別のページからリンクされていれば、URLだけが検索結果に表示される場合があります。',
    whatAiAndBotLooksFor: [
      '「何のページか」が一目で伝わる具体的な <title> と <h1> 見出し（全ページ同じサイト名だけにしない）',
      'JavaScriptが動く前の最初のHTMLに、大切な本文テキストがきちんと入っていること',
      '公開前のテスト設定（noindex タグや Disallow: /）をうっかり消し忘れていないこと',
      '誰が運営・執筆しているかや更新日がはっきり分かり、可能なら構造化データ（JSON-LD）も整っていること',
    ],
    vibeCodingPitfall:
      'ブラウザでは読める記事でも、最初のHTMLには本文が含まれない場合があります。Googleが描画した内容はSearch ConsoleのURL検査で確認できます。',
    recommendedBySiteType: [
      {
        siteType: '個人サービス・ブログ・企業サイト・EC（人に見てもらいたい公開サイト全般）',
        recommendation: '検索に公開するページの巡回を許可する',
        reason:
          'サイト全体を巡回禁止にすると公開記事の本文まで取得できなくなります。非公開のページは認証で保護してください。',
      },
      {
        siteType: 'Google検索には載せたいけれど、GeminiのAI学習は断りたいサイト',
        recommendation: 'Googlebotは「許可」のまま、Google-Extended だけを拒否する',
        reason:
          'Googleの検索巡回と、検索以外の生成AI製品での利用には別々の設定があります。',
      },
    ],
    robotsAllowSnippet: '# Googlebot は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: Googlebot\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'Google-Extended',
        targetSlug: 'google-extended',
        targetName: 'Gemini / Vertex 利用管理',
        difference:
          'Googlebotは「Google検索とAI Overviews」のため、Google-Extendedは「Gemini等のモデル学習やAIサービスでの参照」を管理するための別の札です。学習だけ断りたいときはGooglebotは許可のままにします。',
      },
      {
        targetUserAgent: 'Bingbot',
        targetSlug: 'bingbot',
        targetName: 'Bing / Copilot 検索',
        difference:
          'どちらも「普通の検索エンジン」のロボットで、Google向けかMicrosoft（Bing・Copilot）向けかの違いです。公開サイトなら両方とも許可しておくのが自然です。',
      },
    ],
    officialDocTitle: 'Google クローラー（ユーザー エージェント）の概要',
    officialDocUrl: 'https://developers.google.com/search/docs/crawling-indexing/overview-google-crawlers',
  },
  {
    slug: 'bingbot',
    userAgent: 'Bingbot',
    oneLineSummary: 'Bing検索やMicrosoft Copilot（さらに周辺検索サービス）の情報源になる検索クローラー',
    defaultPolicyBadge: 'allow-recommended',
    defaultPolicyLabel: '公開サイトは原則「許可」推奨',
    whatIsIt:
      'Microsoftの検索エンジン「Bing」と、WindowsやEdgeに標準で入っている「Microsoft Copilot」のWeb検索のために巡回する公式クローラーです。さらにDuckDuckGoなどいくつかの外部検索サービスも、裏側でBingの検索データベースを活用しています。',
    howItWorksPlain:
      'Bingbotは公開ページを巡回してBingの索引を作ります。サイトマップでは、運営者が見つけてほしいURLを知らせることができます。',
    whatHappensIfAllowed:
      'Bing検索やMicrosoft Copilotの回答内リンクに加え、Bingの仕組みを使う検索サービスからもあなたのサイトを見つけてもらえます。',
    whatHappensIfBlocked:
      'Bingbotは対象の本文を取得できなくなります。Bingの登録状況はBing Webmaster Toolsで確認できます。',
    whatAiAndBotLooksFor: [
      '最初のHTMLに本文・見出し・リンクがそのまま出力されていること（JavaScript頼みにしすぎない）',
      '新しいページを早く見つけてもらうため、sitemap.xml の場所を robots.txt に書いておくこと',
      '似たURLが重複しないよう canonical（代表URL）をきちんと指定しておくこと',
      '内容が素直に伝わるタイトル・説明文と、ページ内の明確な更新日',
    ],
    vibeCodingPitfall:
      'Bing向けの設定はGoogle向けと個別に確認できます。公開したページをBingで検索できるようにしたいときは、Bingbotの拒否指定が残っていないか調べてください。',
    recommendedBySiteType: [
      {
        siteType: 'BtoBサービス・企業サイト・個人アプリ・ブログ全般',
        recommendation: '「許可」にする',
        reason:
          'Bingからページを見つけてほしい場合はBingbotによる巡回を許可します。',
      },
      {
        siteType: 'ログイン必須の管理画面・会員限定ページ',
        recommendation: 'ログイン認証で守ったうえで、不要なパスだけ除外',
        reason:
          '公開トップページは許可しつつ、検索に載せたくない管理画面URLだけを個別に除外します。',
      },
    ],
    robotsAllowSnippet: '# Bingbot は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: Bingbot\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'Googlebot',
        targetSlug: 'googlebot',
        targetName: 'Google 検索',
        difference:
          'GooglebotはGoogle検索用、BingbotはBingとMicrosoft Copilot用です。どちらも検索流入の入り口なので、公開サイトでは両方許可しておきます。',
      },
      {
        targetUserAgent: 'OAI-SearchBot',
        targetSlug: 'oai-searchbot',
        targetName: 'ChatGPT 検索',
        difference:
          'ChatGPT検索はOpenAI独自の OAI-SearchBot で巡回しつつ外部検索も補助に使うことがあるため、BingbotとOAI-SearchBotをどちらも許可しておくと取りこぼしを減らせます。',
      },
    ],
    officialDocTitle: 'Bing クローラー（Bingbot）公式ドキュメント',
    officialDocUrl: 'https://www.bing.com/webmasters/help/which-crawlers-does-bing-use-8c184ec0',
  },
  {
    slug: 'oai-searchbot',
    userAgent: 'OAI-SearchBot',
    oneLineSummary: 'ChatGPTの「検索結果」にあなたのサイト名と出典リンクを載せるための検索専用ボット',
    defaultPolicyBadge: 'allow-recommended',
    defaultPolicyLabel: 'AI検索に出したいなら「許可」推奨',
    whatIsIt:
      'OpenAIが「ChatGPT検索（ChatGPT Search）」でWebの最新情報を調べ、回答の中にあなたのサイト名やURLリンク（出典）を載せるために巡回させている検索専用クローラーです。AIの頭脳を鍛える「モデル学習（GPTBot）」とははっきり役割が分けられており、OpenAI公式も学習には使わないと明記しています。',
    howItWorksPlain:
      'OpenAIは公開ページを探してChatGPT検索に載せるためにOAI-SearchBotを使います。CrawlLensはサーバーが最初に返したHTMLを調べます。',
    whatHappensIfAllowed:
      'ChatGPTで関連する質問がされたとき、あなたのページが情報源として取り上げられ、クリックできるリンク付きで紹介されるチャンスが生まれます。',
    whatHappensIfBlocked:
      '拒否したページはChatGPT検索の回答用に表示されなくなります。利用者をサイトへ案内するためのリンクは残る場合があります。',
    whatAiAndBotLooksFor: [
      '初期HTMLに説明があるか、ブラウザで表示した本文と比べる',
      '質問に対する結論・手順・料金・スペックなどが、見出し（H1〜H3）と箇条書きで整理されていること',
      '誰が発信している情報かが一目でわかること（運営者名・著者・更新日・構造化データ）',
      'Cloudflareなどのセキュリティ制限（WAF）で公式ボットまで403エラーで弾いてしまっていないこと',
    ],
    vibeCodingPitfall:
      '学習用のGPTBotと検索用のOAI-SearchBotは個別に設定できます。学習だけを断りたい場合は検索用のルールも確認してください。',
    recommendedBySiteType: [
      {
        siteType: '集客・認知を広げたいサービス・個人開発アプリ・ブログ・企業サイト',
        recommendation: '「許可」にする（学習だけ断りたいなら GPTBot を拒否）',
        reason:
          'ChatGPT経由で「おすすめツール」や「比較記事」としてリンク付きで紹介される窓口を閉じないため、検索用は許可しておくのがおすすめです。',
      },
      {
        siteType: 'ChatGPTの検索結果にも一切出したくないサイト',
        recommendation: '「拒否（Disallow: /）」にする',
        reason:
          '出典リンク付きの検索露出も不要であれば明示的に拒否できます。なお、設定変更がOpenAI側に反映されるまでおよそ24時間かかります。',
      },
    ],
    robotsAllowSnippet: '# OAI-SearchBot は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: OAI-SearchBot\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'GPTBot',
        targetSlug: 'gptbot',
        targetName: 'OpenAI モデル学習',
        difference:
          'ここが一番の分け目です。OAI-SearchBotは「ChatGPT検索でリンクを出すため」、GPTBotは「将来のAIモデルの教材にするため」の別ボットです。「GPTBotは拒否・OAI-SearchBotは許可」と使い分けできます。',
      },
      {
        targetUserAgent: 'ChatGPT-User',
        targetSlug: 'chatgpt-user',
        targetName: 'ChatGPT ユーザー取得',
        difference:
          'OAI-SearchBotは普段から自動で巡回して検索リストを作るロボット、ChatGPT-Userは人間がチャット画面でURLを貼った瞬間に見に行くお使いロボットです。',
      },
    ],
    officialDocTitle: 'OpenAI 公式クローラー仕様（OAI-SearchBot / GPTBot / ChatGPT-User）',
    officialDocUrl: 'https://developers.openai.com/api/docs/bots',
  },
  {
    slug: 'perplexitybot',
    userAgent: 'PerplexityBot',
    oneLineSummary: 'AI検索エンジン「Perplexity」の回答と出典リンクに表示されるための検索ボット',
    defaultPolicyBadge: 'allow-recommended',
    defaultPolicyLabel: 'AI検索に出したいなら「許可」推奨',
    whatIsIt:
      '出典リンク付きのAI検索として使われている「Perplexity」が、回答の根拠になるページを探して検索インデックスを作るために巡回する公式クローラーです。Perplexityの公式ドキュメントでは、基盤モデルの学習用ではなく検索結果・引用表示のためだと明記されています。',
    howItWorksPlain:
      'PerplexityBotはrobots.txtの指定に従い、検索結果で見つけてリンクできるようにページを収集します。',
    whatHappensIfAllowed:
      '公開ページがPerplexityの検索結果や回答の出典候補になります。引用の有無は実際の回答で確認できます。',
    whatHappensIfBlocked:
      'このボットによる巡回を拒否すると、Perplexityがそのページを検索用に取得することを制限できます。',
    whatAiAndBotLooksFor: [
      '実体験や一次情報、具体的な数値、比較表、よくある質問（FAQ）など引用しやすいはっきりした文章',
      'JavaScriptを動かさなくても最初のHTMLに本文がしっかり入っていること',
      'ページタイトル・公開日・更新日・著者がHTMLやJSON-LDで正しく書かれていること',
      '表示が安定していて、アクセス時にエラー（403や500番台）で弾かれないこと',
    ],
    vibeCodingPitfall:
      '画像の中にしかない料金や、クリック後に初めて読み込む説明は、初期HTMLのテキストだけでは確認できません。画面の表示と本文の抜粋を比べてください。',
    recommendedBySiteType: [
      {
        siteType: 'SaaS・個人開発アプリ・解説記事・企業サイト',
        recommendation: '「許可」にする',
        reason:
          '検索結果にページへのリンクを載せてほしい場合は、PerplexityBotの巡回を許可します。',
      },
      {
        siteType: 'AI検索での要約・引用そのものを避けたいメディアや会員制サイト',
        recommendation: '「拒否（Disallow: /）」にする',
        reason:
          '検索インデックスに載せたくない場合は明示的に Disallow を書いておきます。',
      },
    ],
    robotsAllowSnippet: '# PerplexityBot は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: PerplexityBot\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'Perplexity-User',
        targetSlug: 'perplexity-user',
        targetName: 'Perplexity ユーザー取得',
        difference:
          'PerplexityBotは事前の自動巡回（robots.txtを尊重）用、Perplexity-Userはユーザーが質問した瞬間にURLを取りに行くボット（原則としてrobots.txtを無視）という大きな違いがあります。',
      },
      {
        targetUserAgent: 'OAI-SearchBot',
        targetSlug: 'oai-searchbot',
        targetName: 'ChatGPT 検索',
        difference:
          'どちらも「AI検索に出典リンクを出すためのボット」で、運営元がPerplexityかOpenAIかの違いです。AI検索から人に見つけてもらいたいなら両方許可しておきます。',
      },
    ],
    officialDocTitle: 'Perplexity 公式クローラー仕様（PerplexityBot / Perplexity-User）',
    officialDocUrl: 'https://docs.perplexity.ai/docs/resources/perplexity-crawlers',
  },
  {
    slug: 'claude-searchbot',
    userAgent: 'Claude-SearchBot',
    oneLineSummary: 'AnthropicのAI「Claude」のWeb検索機能でサイトを案内するための検索ボット',
    defaultPolicyBadge: 'allow-recommended',
    defaultPolicyLabel: 'AI検索に出したいなら「許可」推奨',
    whatIsIt:
      'AnthropicのAI「Claude」に組み込まれているWeb検索機能で、質問に合うページを見つけて出典リンク付きで案内するための検索用クローラーです。モデル学習用の「ClaudeBot」とは別の名前で管理されています。',
    howItWorksPlain:
      'AnthropicはClaude-SearchBotを使ってウェブ検索を改善しています。サイト運営者はrobots.txtで対象パスを指定できます。',
    whatHappensIfAllowed:
      'Claudeの検索用クローラーが対象ページを取得できます。回答にどのページが引用されるかは検索内容によります。',
    whatHappensIfBlocked:
      '該当ページの取得を制限できます。Claudeの検索結果に現れる機会にも影響する可能性があります。',
    whatAiAndBotLooksFor: [
      '最初のHTMLからメインの本文が途切れず読み取れること（SSRや事前書き出しなど）',
      'H1→H2→H3と見出しの階層がきれいで、見出しごとに要点がすっきりまとまっていること',
      '機能・制限・料金・手順などが誇張なく正確に書かれていること',
      '技術ドキュメントや製品サイトなら、主要ページをまとめた /llms.txt を置いておくと親切（任意）',
    ],
    vibeCodingPitfall:
      '検索と学習で方針が違う場合は、Claude-SearchBotとClaudeBotの設定をそれぞれ確認してください。',
    recommendedBySiteType: [
      {
        siteType: '開発ツール・技術ブログ・SaaS・一般公開サイト',
        recommendation: '「許可」にする（学習だけ断りたいなら ClaudeBot を拒否）',
        reason:
          'Claudeで調べものをしている人に見つけてもらうため、検索用ボットは許可しておくのがおすすめです。',
      },
      {
        siteType: 'AI検索への掲載そのものを望まないサイト',
        recommendation: '「拒否（Disallow: /）」にする',
        reason:
          '検索用・学習用ともに止めたい場合は、Claude-SearchBot と ClaudeBot の両方に Disallow を書きます。',
      },
    ],
    robotsAllowSnippet: '# Claude-SearchBot は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: Claude-SearchBot\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'ClaudeBot',
        targetSlug: 'claudebot',
        targetName: 'Anthropic モデル学習',
        difference:
          'Claude-SearchBotは「ClaudeのWeb検索でリンクを出すため」、ClaudeBotは「Claudeのモデル学習データ収集」のボットです。学習だけ断りたいときはClaudeBotだけ拒否できます。',
      },
      {
        targetUserAgent: 'Claude-User',
        targetSlug: 'claude-user',
        targetName: 'Claude ユーザー取得',
        difference:
          'Claude-SearchBotは事前の自動巡回、Claude-UserはユーザーがチャットでURLを渡して「これを読んで」と頼んだ瞬間のリアルタイム取得用です。',
      },
    ],
    officialDocTitle: 'Anthropic 公式クローラー案内（ClaudeBot / Claude-SearchBot / Claude-User）',
    officialDocUrl: 'https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler',
  },
  {
    slug: 'chatgpt-user',
    userAgent: 'ChatGPT-User',
    oneLineSummary: '誰かがChatGPTにURLを渡して「このページを要約して」と頼んだ瞬間に開くお使いボット',
    defaultPolicyBadge: 'allow-recommended',
    defaultPolicyLabel: '通常は「許可」がおすすめ',
    whatIsIt:
      'ChatGPTの利用者が公開ページの確認を頼むと、ChatGPT-Userがその人に代わってアクセスすることがあります。',
    howItWorksPlain:
      'OpenAIは、人の依頼で取得するときにはrobots.txtの指定が適用されない場合があると説明しています。',
    whatHappensIfAllowed:
      '利用者が依頼したページの取得に使われます。実際に開けるかはサーバーの応答や認証にも左右されます。',
    whatHappensIfBlocked:
      'robots.txtに拒否と書いても、利用者の依頼による取得には適用されない場合があります。非公開の情報は認証で保護してください。',
    whatAiAndBotLooksFor: [
      '料金・機能・よくある質問などの大事な情報が、最初のHTMLに普通のテキストで書かれていること',
      'アクセスしたときに時間がかかりすぎず、正常にHTML（ステータス200）を返せること',
      'セキュリティ設定（WAF）が強すぎて、正規のアクセスまで一斉に弾いてしまわないこと',
    ],
    vibeCodingPitfall:
      'URLを渡しても内容を読み出せないときは、まずサーバーの応答と、初期HTMLに含まれる本文を確かめてください。',
    recommendedBySiteType: [
      {
        siteType: 'LP・製品ページ・採用ページ・ドキュメント・ブログ',
        recommendation: '「許可」にする',
        reason:
          '相手がわざわざあなたのURLを調べてくれている場面なので、きれいに読める状態にしておくのが一番親切です。',
      },
      {
        siteType: '有料会員限定・社内専用ページ',
        recommendation: '必ずログイン認証やアクセス制限で保護する',
        reason:
          'ユーザー代行型のボットは robots.txt だけでは防ぎきれないケースがあります。非公開ページは認証壁で守るのが鉄則です。',
      },
    ],
    robotsAllowSnippet: '# ChatGPT-User は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: ChatGPT-User\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'OAI-SearchBot',
        targetSlug: 'oai-searchbot',
        targetName: 'ChatGPT 検索',
        difference:
          'OAI-SearchBotは普段から自動巡回して検索リストを作るボット、ChatGPT-Userは利用者がチャットで操作した瞬間にだけ飛んでくるボットです。',
      },
      {
        targetUserAgent: 'GPTBot',
        targetSlug: 'gptbot',
        targetName: 'OpenAI モデル学習',
        difference:
          'GPTBotはAIのモデル学習用に巡回するボットです。「GPTBotは拒否して、ChatGPT-UserとOAI-SearchBotは許可する」という使い分けがよく選ばれています。',
      },
    ],
    officialDocTitle: 'OpenAI 公式クローラー仕様（ChatGPT-User）',
    officialDocUrl: 'https://developers.openai.com/api/docs/bots',
  },
  {
    slug: 'claude-user',
    userAgent: 'Claude-User',
    oneLineSummary: '誰かがClaudeにURLを渡して「このページを読んで」と頼んだ瞬間に取得するボット',
    defaultPolicyBadge: 'allow-recommended',
    defaultPolicyLabel: '通常は「許可」がおすすめ',
    whatIsIt:
      '人間がClaudeのチャット上でURLを指定して、要約・翻訳・仕様確認・コード参照などを頼んだときに、その場限りでページを読みに来るユーザー起点のボットです。サイト全体を自動で巡回するクローラーではありません。',
    howItWorksPlain:
      '利用者がClaudeにページの参照を依頼したとき、その内容を取得するために使われます。',
    whatHappensIfAllowed:
      '利用者が指定したページをClaudeが直接参照できる候補になります。',
    whatHappensIfBlocked:
      'AnthropicはClaude-Userの拒否指定を尊重すると説明しています。そのページを利用者の依頼で参照する機能に影響します。',
    whatAiAndBotLooksFor: [
      'JavaScriptを動かさなくても、最初のHTMLに本文やコード例がそのまま入っていること',
      '飾りのタグが多すぎず、<main> や <article> の中にページの要点がまとまっていること',
      '案内用のllms.txtは任意。Claude-Userによる取得は指定されたURLで確かめる',
    ],
    vibeCodingPitfall:
      '画面にある説明をClaudeが取得できたかを調べるときは、対象URL、サーバーの応答、初期HTMLの内容を順に確認してください。',
    recommendedBySiteType: [
      {
        siteType: '開発者向けドキュメント・SaaS・一般公開Webサイト',
        recommendation: '「許可」にする',
        reason:
          '相手があなたのページを読みたくてURLを渡している場面なので、許可しておく方が体験が良くなります。',
      },
      {
        siteType: 'AIチャットからのリアルタイム閲覧も制限したいサイト',
        recommendation: '「拒否（Disallow: /）」にする',
        reason:
          'Anthropicは Claude-User も robots.txt で個別に制御できると案内しているため、方針上制限したい場合は明記します（機密ページは必ず認証も併用してください）。',
      },
    ],
    robotsAllowSnippet: '# Claude-User は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: Claude-User\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'Claude-SearchBot',
        targetSlug: 'claude-searchbot',
        targetName: 'Claude Web検索',
        difference:
          'Claude-SearchBotは検索用の自動巡回、Claude-Userは人間がチャットで操作した瞬間のその場取得という違いがあります。',
      },
      {
        targetUserAgent: 'ClaudeBot',
        targetSlug: 'claudebot',
        targetName: 'Anthropic モデル学習',
        difference:
          'ClaudeBotはモデル学習用の自動巡回です。学習だけ断りたいときは ClaudeBot を拒否し、Claude-User は許可のままにしておく使い分けができます。',
      },
    ],
    officialDocTitle: 'Anthropic 公式クローラー案内（Claude-User）',
    officialDocUrl: 'https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler',
  },
  {
    slug: 'perplexity-user',
    userAgent: 'Perplexity-User',
    oneLineSummary: 'Perplexityでユーザーが質問した瞬間にURLをリアルタイム確認しに行くボット',
    defaultPolicyBadge: 'allow-recommended',
    defaultPolicyLabel: '通常は「許可」がおすすめ',
    whatIsIt:
      'Perplexityで誰かが具体的なURLや最新トピックについて質問した際、その場でページの内容を確認しに行くユーザー起点のボットです。事前の自動巡回ボット（PerplexityBot）とは役割が分かれています（公式ドキュメント上、こちらも基盤モデルの事前学習には使われないとされています）。',
    howItWorksPlain:
      'ユーザーがリンクを開いて中身を確かめる動きを代行する仕組みです。そのためPerplexity公式ドキュメントでも、Perplexity-User は原則として robots.txt のルールを無視する（自動クローラーとは扱いが異なる）と明記されています。',
    whatHappensIfAllowed:
      '利用者の質問に応じて対象ページを取得することがあります。許可指定だけではページを取得した実績は分かりません。',
    whatHappensIfBlocked:
      'Perplexityは、利用者が依頼した取得では通常robots.txtの指定を適用しないと説明しています。非公開の情報は認証で保護してください。',
    whatAiAndBotLooksFor: [
      '最新の価格・発売日・仕様変更などが、最初のHTMLに普通のテキストで明記されていること',
      'サーバー応答が速く、正常なステータス（HTTP 200）でページを返せること',
      '代表URL（canonical）やページタイトルが分かりやすく整っていること',
    ],
    vibeCodingPitfall:
      '「robots.txt に Disallow: / を書いておけば、誰も見られず完全に隠せる」と思い込んでしまうのはとても多い誤解です。robots.txt はあくまで「巡回ボットへのお願い」であり、ユーザー代行型の Perplexity-User のように対象外となる仕組みもあります。見られて困るページは必ずパスワードやログイン認証で守ってください。',
    recommendedBySiteType: [
      {
        siteType: '公開情報・商品ページ・ニュース・ブログ・企業サイト',
        recommendation: '「許可」にする（特別な制限は不要）',
        reason:
          'ユーザーが直接あなたのページを調べている場面なので、最新の情報を正確に読み取ってもらう方が親切です。',
      },
      {
        siteType: '会員限定・非公開・厳格にアクセスを制限したいページ',
        recommendation: 'robots.txt ではなくログイン認証やWAF／IP制限で守る',
        reason:
          'Perplexity-User は原則 robots.txt を無視するため、公開したくない情報は必ず認証壁で保護します（公式IPリストも公開されています）。',
      },
    ],
    robotsAllowSnippet: '# Perplexity-User は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: Perplexity-User\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'PerplexityBot',
        targetSlug: 'perplexitybot',
        targetName: 'Perplexity 検索',
        difference:
          'PerplexityBotは事前の自動巡回用で robots.txt を尊重します。一方 Perplexity-User は質問時のその場取得用で、原則 robots.txt を無視します。',
      },
      {
        targetUserAgent: 'ChatGPT-User',
        targetSlug: 'chatgpt-user',
        targetName: 'ChatGPT ユーザー取得',
        difference:
          'どちらも「人の操作をきっかけにその場でページを取りに行くボット」で、運営元がPerplexityかOpenAIかの違いです。',
      },
    ],
    officialDocTitle: 'Perplexity 公式クローラー仕様（Perplexity-User）',
    officialDocUrl: 'https://docs.perplexity.ai/docs/resources/perplexity-crawlers',
  },
  {
    slug: 'gptbot',
    userAgent: 'GPTBot',
    oneLineSummary: 'OpenAIが将来のAIモデルを学習（トレーニング）させるために巡回するデータ収集ボット',
    defaultPolicyBadge: 'block-if-no-training',
    defaultPolicyLabel: '方針で判断（学習拒否なら「拒否」）',
    whatIsIt:
      'OpenAIが次世代のGPTモデルなどを賢くするための教材データとして、公開されているWebページの文章を集める公式クローラーです。「ChatGPTの検索結果に出すため」の OAI-SearchBot とは完全に別のボットです。',
    howItWorksPlain:
      'GPTBotは公開サイトのrobots.txtを参照します。学習候補の収集を拒否したいページは、GPTBotのグループに対象パスを指定してください。',
    whatHappensIfAllowed:
      'あなたのサイトの公開情報が、将来のOpenAIモデルの知識づくりに教材として使われる可能性があります（検索結果のように、毎回出典リンク付きで紹介される仕組みではありません）。',
    whatHappensIfBlocked:
      'GPTBotによる今後の学習用データ収集を拒否できます。ChatGPT検索の巡回はOAI-SearchBotで別に指定します。',
    whatAiAndBotLooksFor: [
      '「学習だけ断り、ChatGPT検索には出したい」なら、GPTBot を拒否しつつ OAI-SearchBot は許可と書き分けること',
      'サイト全体ではなく一部フォルダ（例：/blog/ や /works/）だけ学習から外すこともできる',
      'オープンソースや公開ドキュメントなど「むしろAIに仕様を覚えてほしい」ページは許可のままにする選択肢もある',
    ],
    vibeCodingPitfall:
      '「GPTBotを止めるとChatGPT検索にも出なくなるのでは？」と不安で放置したり、反対に「AIを全部止めよう」として検索用の OAI-SearchBot まで止めてしまう失敗が本当に多いです。迷ったら「学習（GPTBot）は拒否、検索（OAI-SearchBot）は許可」と分けて書くのが今の定番バランスです。',
    recommendedBySiteType: [
      {
        siteType: '独自記事・創作物・ノウハウ・企業コンテンツを守りたいサイト',
        recommendation: '「拒否（Disallow: /）」にする（OAI-SearchBotは許可）',
        reason:
          'ChatGPT検索からの集客の窓口は残しながら、コンテンツのAI学習利用だけをスマートに断れます。',
      },
      {
        siteType: 'オープンソース・APIドキュメントなどAIにも正しく覚えてほしいサイト',
        recommendation: '「許可」にする',
        reason:
          '自作ライブラリやツールの使い方をAIが知識として知ってくれると、利用者がAIに聞いたときに正しいコードを提案してもらいやすくなります。',
      },
    ],
    robotsAllowSnippet: '# GPTBot は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: GPTBot\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'OAI-SearchBot',
        targetSlug: 'oai-searchbot',
        targetName: 'ChatGPT 検索',
        difference:
          'GPTBot＝モデル学習用、OAI-SearchBot＝ChatGPT検索のリンク表示用です。ここを切り分けるだけで「守りながら見つけてもらう」設定ができます。',
      },
      {
        targetUserAgent: 'ClaudeBot',
        targetSlug: 'claudebot',
        targetName: 'Anthropic モデル学習',
        difference:
          'どちらも「AIモデルの教材を集めるクローラー」で、運営元がOpenAI（GPTBot）かAnthropic（ClaudeBot）かの違いです。',
      },
    ],
    officialDocTitle: 'OpenAI 公式ドキュメント（GPTBot）',
    officialDocUrl: 'https://developers.openai.com/api/docs/bots',
  },
  {
    slug: 'claudebot',
    userAgent: 'ClaudeBot',
    oneLineSummary: 'AnthropicがAIモデル「Claude」の学習データを収集するための公式クローラー',
    defaultPolicyBadge: 'block-if-no-training',
    defaultPolicyLabel: '方針で判断（学習拒否なら「拒否」）',
    whatIsIt:
      'Anthropicが次世代Claudeモデルの学習や安全性・性能向上のために公開Webページを収集するクローラーです。ClaudeのWeb検索で出典リンクを出す「Claude-SearchBot」や、ユーザー操作時に開く「Claude-User」とははっきり分けられています。',
    howItWorksPlain:
      'Anthropicは2026年10月30日に共通の学習シグナル「__usage_ai-training」への対応を段階的に始めました。ClaudeBotの個別指定があればそちらを優先します。',
    whatHappensIfAllowed:
      '公開ページの文章や構造が、Anthropicの将来のAIモデル学習・改善の教材データとして使われる可能性があります。',
    whatHappensIfBlocked:
      '対象パスの今後のコンテンツをAnthropicの学習用データセットから除く意思を示せます。検索巡回と利用者の依頼による取得にはそれぞれ別の指定があります。',
    whatAiAndBotLooksFor: [
      '学習を断りたい場合は、robots.txt に「User-agent: ClaudeBot」とスペルミスなく書くこと（User-agent名の大文字・小文字は規格上区別されませんが、公式表記で揃えると見直しやすくなります。なお Disallow: の後に書くURLパスは大文字・小文字が区別されます）',
      '学習だけ拒否して検索露出を残したいなら、Claude-SearchBot まで一緒にブロックしないよう分けて書くこと',
      '公開ドキュメントなどで許可する場合は、キャッシュ設定を整えておくと小規模サーバーでも負荷を抑えやすい',
    ],
    vibeCodingPitfall:
      '昔のブログ記事を参考にして古い名前（anthropic-ai など）だけ書き、今の公式名「ClaudeBot」を書き漏らしているケースが意外と多いです。また、個人サーバーや安価なVPSでアクセスが増えて重くなったとき、robots.txt で ClaudeBot の巡回範囲を絞ると落ち着くことがあります。',
    recommendedBySiteType: [
      {
        siteType: '独自コンテンツの保護を優先したいメディア・ブログ・企業サイト',
        recommendation: '「拒否（Disallow: /）」にする（Claude-SearchBotは許可）',
        reason:
          '検索経由の露出とモデル学習への利用をきれいに切り分けられます。',
      },
      {
        siteType: 'オープンソース・技術仕様書などAIの知識に入ってほしい公開ドキュメント',
        recommendation: '「許可」にする',
        reason:
          '公開資料を学習候補として収集することを許可できます。モデルが特定の仕様を学んだかどうかはここでは分かりません。',
      },
    ],
    robotsAllowSnippet: '# ClaudeBot は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: ClaudeBot\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'Claude-SearchBot',
        targetSlug: 'claude-searchbot',
        targetName: 'Claude Web検索',
        difference:
          'ClaudeBot＝モデル学習用、Claude-SearchBot＝ClaudeのWeb検索リンク表示用です。',
      },
      {
        targetUserAgent: 'GPTBot',
        targetSlug: 'gptbot',
        targetName: 'OpenAI モデル学習',
        difference:
          'どちらもモデル学習用のクローラーです。学習を断る方針なら GPTBot と ClaudeBot をセットで拒否するのが一般的です。',
      },
    ],
    officialDocTitle: 'Anthropic 公式クローラー案内（ClaudeBot）',
    officialDocUrl: 'https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler',
  },
  {
    slug: 'google-extended',
    userAgent: 'Google-Extended',
    oneLineSummary: 'Googleが収集したコンテンツを生成AI製品の学習や回答の根拠に使う際の制御トークン',
    isControlToken: true,
    defaultPolicyBadge: 'block-if-no-training',
    defaultPolicyLabel: '方針で判断（検索順位には無影響）',
    whatIsIt:
      'Google-Extendedは、Googleが収集済みのコンテンツの利用目的を指定するための名前です。専用のクローラーはありません。',
    howItWorksPlain:
      '対象はGoogleが提供する商用生成AI製品の将来の基盤モデルの学習や、検索以外の対象製品が回答の根拠として使う情報です。適用範囲と例外は公式資料で確認できます。',
    whatHappensIfAllowed:
      '対象製品での学習や回答の根拠としての利用を許可します。特定のページが実際に使われたかは公開設定からは分かりません。',
    whatHappensIfBlocked:
      '対象となる利用を拒否できます。Google検索内のAIによる概要やAIモードへの掲載はSearch Consoleの「検索の生成AI」設定で管理します。',
    whatAiAndBotLooksFor: [
      '「Google検索（Googlebot）」と「Gemini利用管理（Google-Extended）」を混同せず書き分けること',
      'サーバーのログに Google-Extended が見つからなくても故障ではない（Googlebot等が代わりに読み取る仕組みのため）',
      'Google検索内のAI機能への掲載を管理したい場合は、Search Consoleで対象プロパティの設定を確認する',
    ],
    vibeCodingPitfall:
      'Googlebotの巡回を止めると通常検索向けにも本文を取得できなくなります。生成AI製品での利用だけを管理したいときはGoogle-Extendedの指定を確認してください。',
    recommendedBySiteType: [
      {
        siteType: 'Google検索の流入は守りつつ、AI学習利用だけ控えたいサイト',
        recommendation: 'Googlebotは許可＋Google-Extendedを「拒否（Disallow: /）」',
        reason:
          'Google検索の順位や掲載に一切影響を出さずに、Gemini学習等への利用を断れます。',
      },
      {
        siteType: 'Geminiアプリ上でも自社情報を参照・紹介してほしいサイト',
        recommendation: '「許可」にする',
        reason:
          'Google-ExtendedはGeminiアプリが最新Web情報を調べて答える仕組み（グラウンディング）にも関わるため、Gemini経由の露出も欲しい場合は許可を選びます。',
      },
    ],
    robotsAllowSnippet: '# Google-Extended は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: Google-Extended\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'Googlebot',
        targetSlug: 'googlebot',
        targetName: 'Google 検索',
        difference:
          'Googlebotは検索のために巡回します。Google-Extendedは収集済みの内容を対象の生成AI製品でどう利用できるかを指定します。',
      },
      {
        targetUserAgent: 'Applebot-Extended',
        targetSlug: 'applebot-extended',
        targetName: 'Apple AI 学習管理',
        difference:
          'Applebot-ExtendedはAppleの基盤モデル学習を管理します。Google-Extendedには対象製品で回答の根拠として使う場合も含まれます。',
      },
    ],
    officialDocTitle: 'Google-Extended の仕組み（Google 検索セントラル公式）',
    officialDocUrl: 'https://developers.google.com/crawling/docs/google-extended',
  },
  {
    slug: 'ccbot',
    userAgent: 'CCBot',
    oneLineSummary: '世界中のAI研究・学習教材に広く使われる公開アーカイブ「Common Crawl」のボット',
    defaultPolicyBadge: 'block-if-no-training',
    defaultPolicyLabel: '方針で判断（学習拒否なら「拒否」）',
    whatIsIt:
      '非営利団体「Common Crawl」が、世界中の公開Webページの記録（アーカイブ）を誰でも使えるように集めているクローラーです。ここで集められた巨大なWebデータセットは、世界中の多くのAI企業・大学・オープンソースLLMの学習教材として幅広く再利用されています。',
    howItWorksPlain:
      'Common Crawlは公開ウェブの記録を収集し、データセットを公開します。サイト運営者はCCBotの巡回をパスごとに指定できます。',
    whatHappensIfAllowed:
      'あなたの公開ページがCommon Crawlの公開アーカイブに入り、さまざまなAIモデルの学習データや学術研究に使われる可能性があります（検索順位や集客への直接のプラス効果はありません）。',
    whatHappensIfBlocked:
      '対象ページに対するCCBotの今後の巡回を制限します。過去に配布されたデータや、第三者による学習への利用状況は判定できません。',
    whatAiAndBotLooksFor: [
      '検索エンジンではないため、「CCBotに見つけてもらうためのSEO対策」をする必要はありません',
      'AI学習を断る方針なら、GPTBot・ClaudeBot だけでなく CCBot まで合わせて拒否しておかないと、公開データセット経由で多くのAI教材に入りやすい点に注意',
    ],
    vibeCodingPitfall:
      'Common Crawlの収集を制限したいときはCCBotを個別に指定します。GPTBotやClaudeBotの指定は、それぞれの提供元の巡回に適用されます。',
    recommendedBySiteType: [
      {
        siteType: '独自記事・創作物・企業ノウハウの学習利用を控えたいサイト',
        recommendation: '「拒否（Disallow: /）」にする',
        reason:
          'Common Crawlによる今後の収集を制限したい場合に、この指定を使えます。',
      },
      {
        siteType: '学術データ・公共情報・オープンな技術資料として広く残したいサイト',
        recommendation: '「許可」にする',
        reason:
          '公共アーカイブや研究への貢献を重視する場合は許可のままにします。',
      },
    ],
    robotsAllowSnippet: '# CCBot は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: CCBot\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'GPTBot',
        targetSlug: 'gptbot',
        targetName: 'OpenAI モデル学習',
        difference:
          'GPTBotはOpenAI単独の学習用、CCBotは世界中の多数のAI開発者が参照する共通アーカイブ（Common Crawl）用です。',
      },
      {
        targetUserAgent: 'ClaudeBot',
        targetSlug: 'claudebot',
        targetName: 'Anthropic モデル学習',
        difference:
          'ClaudeBotはAnthropic単独の学習用です。AI学習を広く断りたい場合は GPTBot・ClaudeBot・CCBot の3つをまとめて拒否します。',
      },
    ],
    officialDocTitle: 'Common Crawl 公式クローラー（CCBot）案内',
    officialDocUrl: 'https://commoncrawl.org/ccbot',
  },
  {
    slug: 'applebot-extended',
    userAgent: 'Applebot-Extended',
    oneLineSummary: 'Siri・Spotlight検索には影響せず、Apple IntelligenceのAI学習利用だけを管理するスイッチ',
    isControlToken: true,
    defaultPolicyBadge: 'block-if-no-training',
    defaultPolicyLabel: '方針で判断（検索表示には無影響）',
    whatIsIt:
      'Appleの「Apple Intelligence」などの生成AI基盤モデルの学習に、あなたのサイトの公開コンテンツを使ってよいかを管理するための専用スイッチ（制御トークン）です。Google-Extended と同じく、別のロボットが巡回するのではなく、通常の検索クローラー（Applebot）が robots.txt のこの記述を読み取って扱いを切り替えます。',
    howItWorksPlain:
      'robots.txt に User-agent: Applebot-Extended と Disallow: / を書くと、Appleは「SiriやSpotlight、Safariの検索候補での案内はそのまま続けつつ、生成AIモデルの学習データには使わない」という処理を行います。',
    whatHappensIfAllowed:
      'Appleの生成AI基盤モデル（Apple Intelligenceや開発者向けAI機能など）の学習データとして、公開Webコンテンツが使われる対象になります。',
    whatHappensIfBlocked:
      'Appleが収集したコンテンツの基盤モデル学習への利用を拒否できます。SiriやSpotlightなどの検索に使うApplebotの巡回には別の指定が適用されます。',
    whatAiAndBotLooksFor: [
      'SiriやSpotlightの検索表示を残したいなら、Applebot 本体ではなく「Applebot-Extended」だけを拒否すること',
      '学習用の収集や利用に関わる各社の設定を、それぞれの提供元の資料で確認する',
    ],
    vibeCodingPitfall:
      '「AppleのAI学習を止めたい」と考えて User-agent: Applebot を Disallow にしてしまうと、iPhoneのSpotlight検索やSiriからの検索表示まで影響を受けてしまいます。学習の管理には、必ず後ろに「-Extended」が付いた Applebot-Extended を使ってください。',
    recommendedBySiteType: [
      {
        siteType: 'iPhone・Safariからの検索表示は残しつつ、AI学習利用だけ控えたいサイト',
        recommendation: 'Applebotは許可のまま＋Applebot-Extendedを「拒否（Disallow: /）」',
        reason:
          '検索表示への影響を避けながら、Apple向けAI学習だけをきれいに断れます。',
      },
      {
        siteType: 'オープン情報としてAI学習への利用を特に制限しないサイト',
        recommendation: '「許可」（または未記載のまま既定許可）',
        reason:
          '特別な制限方針がなければ、robots.txt に何も書かなくても問題ありません。',
      },
    ],
    robotsAllowSnippet: '# Applebot-Extended は共通の設定を引き継ぎます。専用の許可グループを追加する必要はありません。',
    robotsDisallowSnippet: 'User-agent: Applebot-Extended\nDisallow: /',
    relatedConfusions: [
      {
        targetUserAgent: 'Google-Extended',
        targetSlug: 'google-extended',
        targetName: 'Gemini / Vertex 利用管理',
        difference:
          'どちらも収集済みコンテンツの利用を制御します。Appleは基盤モデルの学習、Googleは対象製品の学習と回答の根拠としての利用を扱います。',
      },
      {
        targetUserAgent: 'GPTBot',
        targetSlug: 'gptbot',
        targetName: 'OpenAI モデル学習',
        difference:
          'GPTBotは独立して巡回してくる学習ボットですが、Applebot-Extendedは検索用の Applebot が読み取る管理スイッチという仕組みの違いがあります。',
      },
    ],
    officialDocTitle: 'Applebot および Applebot-Extended について（Apple公式サポート）',
    officialDocUrl: 'https://support.apple.com/ja-jp/119829',
  },
];

export interface MergedBotGuide {
  definition: BotDefinition;
  guide: BotDetailedGuide;
}

export function getAllMergedBotGuides(): MergedBotGuide[] {
  return BOT_DEFINITIONS.map((definition) => {
    const guide = BOT_DETAILED_GUIDES.find(
      (g) => g.userAgent.toLowerCase() === definition.userAgent.toLowerCase()
    );
    if (!guide) {
      throw new Error(`Missing detailed bot guide for ${definition.userAgent}`);
    }
    return { definition, guide };
  });
}

export function getBotGuideBySlug(slug: string): MergedBotGuide | undefined {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return undefined;
  const guide = BOT_DETAILED_GUIDES.find((g) => g.slug === normalized);
  if (!guide) return undefined;
  const definition = BOT_DEFINITIONS.find(
    (b) => b.userAgent.toLowerCase() === guide.userAgent.toLowerCase()
  );
  if (!definition) return undefined;
  return { definition, guide };
}

export function getBotGuideByUserAgent(userAgent: string): MergedBotGuide | undefined {
  const normalized = userAgent.trim().toLowerCase();
  if (!normalized) return undefined;
  const guide = BOT_DETAILED_GUIDES.find((g) => g.userAgent.toLowerCase() === normalized);
  if (!guide) return undefined;
  const definition = BOT_DEFINITIONS.find(
    (b) => b.userAgent.toLowerCase() === normalized
  );
  if (!definition) return undefined;
  return { definition, guide };
}

export function getBotGuideHref(userAgentOrSlug: string): string {
  const found =
    getBotGuideBySlug(userAgentOrSlug) ?? getBotGuideByUserAgent(userAgentOrSlug);
  return found ? `?bot=${encodeURIComponent(found.guide.slug)}` : '?bot=googlebot';
}
