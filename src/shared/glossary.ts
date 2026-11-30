export type GlossaryCategory = 'crawler' | 'seo' | 'structure';

export interface GlossaryEntry {
  id: string;
  term: string;
  reading: string;
  category: GlossaryCategory;
  categoryLabel: string;
  summary: string;
  whyItMatters: string;
  patterns: string[];
}

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  {
    id: 'robots-txt',
    term: 'robots.txt',
    reading: 'クローラーへの立ち入りルール表',
    category: 'crawler',
    categoryLabel: 'AI・クローラー',
    summary:
      'サイトのいちばん上（例：https://example.com/robots.txt）に置くテキストファイルです。検索ボットやAIボットに「このページは読んでよい／読まないでほしい」と伝える役割があります。',
    whyItMatters:
      'ファイルがない場合や書いていないボットは既定で「許可」になります。AI学習だけ断り、AI検索は許可する書き分けもここで行います。',
    patterns: ['robots.txt'],
  },
  {
    id: 'user-agent',
    term: 'User-Agent',
    reading: 'ボットが見せる「名札」',
    category: 'crawler',
    categoryLabel: 'AI・クローラー',
    summary:
      '検索ボットやAIボットがサイトへアクセスするときに名乗る識別名のことです。たとえば OpenAI でも検索用の OAI-SearchBot と学習用の GPTBot で名札が分かれています。',
    whyItMatters:
      'robots.txt でこの名札ごとに許可・拒否を書き分けることで、ボットの役割に応じた細かな制御ができます。',
    patterns: ['User-Agent', 'User-agent'],
  },
  {
    id: 'llms-txt',
    term: 'llms.txt',
    reading: 'AI向けのサイト案内メモ（任意規格）',
    category: 'crawler',
    categoryLabel: 'AI・クローラー',
    summary:
      'サイトのルート（/llms.txt）に Markdown 形式で置く、AI向けの目次ファイルです。主要ページへのリンクと簡単な説明をまとめておきます。',
    whyItMatters:
      '提案段階の任意仕様なので未設置でも不利になりません。技術ドキュメントや開発者向けサイトでは親切な案内役になります。',
    patterns: ['llms-full.txt', 'llms.txt'],
  },
  {
    id: 'ai-overviews',
    term: 'AI Overviews',
    reading: 'Google検索の「AIによる概要」',
    category: 'crawler',
    categoryLabel: 'AI・クローラー',
    summary:
      'Googleで検索したとき、通常の検索結果より上にAIが要点をまとめて表示する機能です。回答の根拠になったWebページへの出典リンクも添えられます。',
    whyItMatters:
      'Googlebot にページ内容が正しく読まれており、nosnippet などで抜粋を止めていなければ参照候補になります。',
    patterns: ['AI Overviews', 'AIによる概要', 'AI による概要'],
  },
  {
    id: 'rfc-9309',
    term: 'RFC 9309',
    reading: 'robots.txt の国際標準ルール',
    category: 'crawler',
    categoryLabel: 'AI・クローラー',
    summary:
      '世界中の検索エンジンやクローラーが robots.txt を同じルールで読み取るための公式規格です。長いパス指定が優先されることなどが定められています。',
    whyItMatters:
      'CrawlLens はこの規格どおりに判定しているため、Googlebot などの実際の動きに近い結果を確認できます。',
    patterns: ['RFC 9309'],
  },
  {
    id: 'https',
    term: 'HTTPS',
    reading: '通信を暗号化する安全な接続方式',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      'URLが「https://」から始まる、通信内容を暗号化してやり取りする仕組みです。第三者による盗み見や改ざんを防ぎます。',
    whyItMatters:
      'Google検索でも強く推奨されており、http:// のままだとブラウザに「保護されていない通信」と警告が出て離脱の原因になります。',
    patterns: ['HTTPS'],
  },
  {
    id: 'noindex',
    term: 'noindex',
    reading: '検索結果に載せない強い指示',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      'HTMLのメタタグやHTTPヘッダーに書き、「このページを検索結果に出さないでほしい」と検索エンジンへ伝える指示です。',
    whyItMatters:
      '公開前のテスト設定を消し忘れたまま本番公開すると、Google検索にもAI検索にもページが一切表示されなくなります。',
    patterns: ['noindex'],
  },
  {
    id: 'nosnippet',
    term: 'nosnippet / max-snippet',
    reading: '本文の抜粋表示を制限する指示',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      '検索結果の説明文（スニペット）や Google検索の AI Overviews に、ページ本文を抜粋させない（または文字数を制限する）設定です。',
    whyItMatters:
      '意図的に引用を控えたいときに使いますが、無自覚に付いていると検索結果が殺風景になりクリック率が下がりやすくなります。',
    patterns: ['max-snippet:0', 'max-snippet', 'data-nosnippet', 'nosnippet'],
  },
  {
    id: 'x-robots-tag',
    term: 'X-Robots-Tag',
    reading: 'サーバー応答で伝える検索ルール',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      'HTMLの中ではなく、Webサーバーが返す通信ヘッダー（HTTPレスポンスヘッダー）に noindex などの検索指示を含める方法です。',
    whyItMatters:
      'HTMLを見ても見当たらないのに検索に出ないときは、ホスティング設定などで X-Robots-Tag が付いているケースがあります。',
    patterns: ['X-Robots-Tag'],
  },
  {
    id: 'title-tag',
    term: 'titleタグ（<title>）',
    reading: '検索結果に出るページの看板タイトル',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      'HTMLの <head> 内に書くページ名です。Google検索結果の青い見出しや、ブラウザのタブ名としてそのまま表示されます。',
    whyItMatters:
      '読者がクリックするか決める最重要ポイントです。「ホーム」だけにせず、ページ固有の内容が伝わる10〜65文字（検索結果で省略されにくい目安は30〜60文字）で整えます。',
    patterns: ['titleタグ', '<title>'],
  },
  {
    id: 'meta-description',
    term: 'meta description',
    reading: '検索結果の下に出る短い紹介文',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      'ページ内容を1〜2文で要約しておくHTMLタグです。検索結果でタイトルの下に表示される説明文の候補になります。',
    whyItMatters:
      '直接の順位要因ではありませんが、分かりやすい要約があると検索結果で内容が伝わり、クリックされやすくなります。',
    patterns: ['meta description', 'メタディスクリプション'],
  },
  {
    id: 'h1',
    term: 'H1見出し（<h1>）',
    reading: 'ページの一番大きな主題タイトル',
    category: 'structure',
    categoryLabel: 'HTML・技術',
    summary:
      '本でいえば表紙のタイトルにあたる、ページ内で最上位の見出しタグです。その下に H2・H3 と章立てて使います。',
    whyItMatters:
      'H1が1つに定まっていると、人間だけでなく検索エンジンやAIも「何についてのページか」を素早く理解できます。',
    patterns: ['H1見出し', '<h1>', 'H1'],
  },
  {
    id: 'canonical',
    term: 'canonical（正規URL）',
    reading: '重複ページがあるときの「本家URL」宣言',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      '広告パラメータ（?utm_...）付きURLなど同じ内容のURLが複数あるとき、「検索エンジンにはこのURLを代表として扱ってほしい」と伝えるタグです。',
    whyItMatters:
      'https:// から始まる絶対URLでページ自身を指定しておくと、評価の分散や別ページ誤認を防げます。',
    patterns: ['rel="canonical"', 'canonical'],
  },
  {
    id: 'spa',
    term: 'SPA（Single Page Application）',
    reading: 'JavaScriptで画面を後から組み立てる作り方',
    category: 'structure',
    categoryLabel: 'HTML・技術',
    summary:
      '最初にほぼ空のHTMLを送り、ブラウザ側でJavaScriptを動かしてから文章や画面を表示する仕組みです。React や Vite の初期設定はこの形になります。',
    whyItMatters:
      '多くのAI検索ボットはJavaScriptを動かさず最初のHTMLだけを読むため、SPAのままだと本文が「白紙」に見えてしまうことがあります。',
    patterns: ['SPA'],
  },
  {
    id: 'ssr',
    term: 'SSR（サーバーサイドレンダリング）',
    reading: 'サーバー側で本文入りHTMLを作って送る仕組み',
    category: 'structure',
    categoryLabel: 'HTML・技術',
    summary:
      'ブラウザに任せず、サーバー側であらかじめ本文や見出しの入ったHTMLを完成させてから送る方式です（Next.js や Astro などで利用できます）。',
    whyItMatters:
      'JavaScriptを動かさないAI検索ボットでも最初のHTMLから確実に本文を読めるようになり、表示速度も安定します。',
    patterns: ['サーバーサイドレンダリング', 'SSR'],
  },
  {
    id: 'json-ld',
    term: 'JSON-LD（構造化データ）',
    reading: '著者や会社情報を機械へ伝える裏側の名札',
    category: 'structure',
    categoryLabel: 'HTML・技術',
    summary:
      'HTMLの中に JSON 形式で埋め込む補足データです。「この記事の著者は誰か」「公開日・更新日」「商品価格」「FAQ」などを正確に伝えられます。',
    whyItMatters:
      '必須ではありませんが、Google推奨の形式であり、検索結果のリッチ表示やAIが運営元・著者情報を正しく把握する助けになります。',
    patterns: ['JSON-LD'],
  },
  {
    id: 'schema-org',
    term: 'Schema.org',
    reading: '構造化データの世界共通ルール',
    category: 'structure',
    categoryLabel: 'HTML・技術',
    summary:
      'GoogleやMicrosoftなどが共同で策定している、構造化データの書き方ルール集です。Article（記事）・Organization（会社）・FAQPage などの型が定義されています。',
    whyItMatters:
      'JSON-LD をこのルールに沿って書いておくと、さまざまな検索エンジンやAIが共通の意味として理解できます。',
    patterns: ['Schema.org'],
  },
  {
    id: 'ogp',
    term: 'OGP（Open Graph Protocol）',
    reading: 'SNSやチャット共有時のカード表示設定',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      'X・LINE・Slack などにURLを貼ったとき、サムネイル画像・タイトル・説明文をきれいなカード形式で表示するためのメタタグ群です。',
    whyItMatters:
      'og:title・og:description・https:// から始まる og:image の3つを揃えておくと、共有されたときのクリック率が大きく変わります。',
    patterns: ['OGP', 'og:image', 'og:title', 'og:description'],
  },
  {
    id: 'sitemap',
    term: 'sitemap.xml（サイトマップ）',
    reading: '公開ページ一覧を伝える地図ファイル',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      'サイト内にある公開ページのURLや最終更新日を一覧にまとめたXMLファイルです。通常は /sitemap.xml に設置します。',
    whyItMatters:
      'ページ数が多いサイトや新しく公開したページを、Googlebot や Bingbot に素早く見つけてもらう手助けになります。',
    patterns: ['sitemap.xml', 'サイトマップ'],
  },
  {
    id: 'viewport',
    term: 'viewport（ビューポート）',
    reading: 'スマホ画面幅に合わせる基本設定',
    category: 'structure',
    categoryLabel: 'HTML・技術',
    summary:
      'スマホやタブレットの画面幅に合わせてページを適切な大きさで表示するためのHTMLメタタグです。',
    whyItMatters:
      '未設定だとスマホでPC画面が小さく縮小表示されてしまい、Googleのモバイル評価でも不利になります。',
    patterns: ['viewport'],
  },
  {
    id: 'alt',
    term: '画像 alt 属性',
    reading: '画像の内容を言葉で説明する代替テキスト',
    category: 'structure',
    categoryLabel: 'HTML・技術',
    summary:
      'HTMLの <img> タグに付ける説明文です。画像が読み込めないときや、視覚障がい向けの読み上げソフト・検索クローラーが画像の意味を知るために使います。',
    whyItMatters:
      '意味のある写真や図解に簡潔な alt を入れておくと、画像検索やアクセシビリティの両面で親切なページになります。',
    patterns: ['画像alt属性', 'alt属性'],
  },
  {
    id: 'waf',
    term: 'WAF（ウェブアプリケーションファイアウォール）',
    reading: '不正アクセスを防ぐセキュリティの門番',
    category: 'crawler',
    categoryLabel: 'AI・クローラー',
    summary:
      'Cloudflare などのセキュリティ機能で、攻撃や怪しいアクセスを自動遮断してくれる仕組みです。',
    whyItMatters:
      '設定が厳しすぎると、Googlebot や ChatGPT検索などの正規ボットまで 403 エラーで弾いてしまうことがあるため注意が必要です。',
    patterns: ['WAF'],
  },
  {
    id: 'eeat',
    term: 'E-E-A-T',
    reading: 'Googleが重視する4つの品質視点',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      'Experience（経験）・Expertise（専門性）・Authoritativeness（権威性）・Trust（信頼性）の頭文字です。なかでも「信頼性（Trust）」が最も重要とされています。',
    whyItMatters:
      '運営者情報・著者名・一次体験・HTTPS化などを丁寧に整えることで、読者にも検索エンジンにも信頼されるページになります。',
    patterns: ['E-E-A-T'],
  },
  {
    id: 'crawler',
    term: 'クローラー（検索ボット）',
    reading: 'Webページを自動で読みにくる巡回プログラム',
    category: 'crawler',
    categoryLabel: 'AI・クローラー',
    summary:
      'Google や OpenAI などが世界中のWebサイトを自動で巡回し、HTMLやリンクを読み取るプログラムの総称です。',
    whyItMatters:
      '人間のブラウザとは違い、多くのAIクローラーはJavaScriptを動かさず最初のHTMLだけを読むため、HTMLに本文が入っていないと見落とされます。',
    patterns: ['クローラー', '検索ボット', 'AIボット'],
  },
  {
    id: 'index',
    term: 'インデックス（検索登録）',
    reading: '検索エンジンの巨大な索引への登録',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      'クローラーが読み取ったページ内容を、Google や Bing の検索データベースに登録することです。本の巻末にある「索引」に載るイメージです。',
    whyItMatters:
      'どれだけ良い記事を書いても、noindex などでインデックスされない状態だと検索結果には一切表示されません。',
    patterns: ['インデックス'],
  },
  {
    id: 'text-ratio',
    term: 'テキスト比率',
    reading: 'HTML全体に対する本文テキストの割合',
    category: 'structure',
    categoryLabel: 'HTML・技術',
    summary:
      'ページのHTMLデータ全体のうち、人間が読める文章テキストが何%を占めているかを示す目安値です。',
    whyItMatters:
      '直接のSEO順位要因ではありませんが、極端に低い（1〜2%未満）場合はJavaScript依存で初期HTMLが空っぽ（SPA）になっているサインとして役立ちます。',
    patterns: ['テキスト比率'],
  },
  {
    id: 'http-status',
    term: 'HTTPステータスコード',
    reading: 'サーバーが返す「応答結果の番号」',
    category: 'structure',
    categoryLabel: 'HTML・技術',
    summary:
      'ページへアクセスしたとき、Webサーバーが最初に返す3桁の番号です。200は正常、301/302は転送、403はアクセス拒否、404はページ未検出を意味します。',
    whyItMatters:
      '公開ページは「200」で返るのが基本です。403や404が出ていると検索エンジンやAIボットにページが登録されません。',
    patterns: ['HTTPステータス', 'HTTP 200', 'HTTP 403', 'HTTP 404', '403 エラー', '404'],
  },
  {
    id: 'redirect',
    term: 'リダイレクト（自動転送）',
    reading: '別のURLへ自動で案内する仕組み',
    category: 'seo',
    categoryLabel: '検索・SEO',
    summary:
      'アクセスされたURLから、別の正しいURLへブラウザやクローラーを自動転送する設定です（例：http:// から https:// への統一）。',
    whyItMatters:
      'URL統一には便利ですが、転送が何度も連鎖すると読み込みが遅くなったり、クローラーが途中で追跡をやめる原因になります。',
    patterns: ['リダイレクト'],
  },
  {
    id: 'html-lang',
    term: 'lang属性（言語宣言）',
    reading: 'ページの言語を伝えるHTML設定',
    category: 'structure',
    categoryLabel: 'HTML・技術',
    summary:
      'HTMLの先頭タグに <html lang="ja"> のように書き、このページが日本語（または英語など）で書かれていることを明示する属性です。',
    whyItMatters:
      'スクリーンリーダーの正しい発音やブラウザの自動翻訳誤作動の防止に役立ち、検索エンジンにも言語圏を正確に伝えられます。',
    patterns: ['lang属性', '言語宣言'],
  },
];

const ENTRY_BY_ID = new Map<string, GlossaryEntry>(
  GLOSSARY_ENTRIES.map((entry) => [entry.id, entry])
);

export function getGlossaryEntry(id: string): GlossaryEntry | undefined {
  return ENTRY_BY_ID.get(id);
}

export interface GlossaryTextSegment {
  type: 'text' | 'term';
  text: string;
  termId?: string;
}

interface PatternSpec {
  pattern: string;
  termId: string;
  startsWithAsciiWord: boolean;
  endsWithAsciiWord: boolean;
}

const ALL_PATTERNS: PatternSpec[] = GLOSSARY_ENTRIES.flatMap((entry) =>
  entry.patterns.map((pattern) => ({
    pattern,
    termId: entry.id,
    startsWithAsciiWord: /^[A-Za-z0-9]/.test(pattern),
    endsWithAsciiWord: /[A-Za-z0-9]$/.test(pattern),
  }))
).sort((a, b) => b.pattern.length - a.pattern.length);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const PATTERN_TO_SPEC = new Map<string, PatternSpec>(
  ALL_PATTERNS.map((spec) => [spec.pattern.toLowerCase(), spec])
);

const COMBINED_TOKEN_REGEX = new RegExp(
  `(https?:\\/\\/[^\\s、。）)「」『』<>"]+)|(${ALL_PATTERNS.map((spec) => {
    const escaped = escapeRegex(spec.pattern);
    const prefix = spec.startsWithAsciiWord ? '(?<![A-Za-z0-9_])' : '';
    const suffix = spec.endsWithAsciiWord ? '(?![A-Za-z0-9_])' : '';
    return `${prefix}${escaped}${suffix}`;
  }).join('|')})`,
  'g'
);

/**
 * Splits plain text into regular text and glossary term segments.
 * - Preserves full URLs untouched so raw URLs like https://example.com/robots.txt are never split.
 * - Highlights only the first occurrence of each glossary entry per text block for calm readability.
 */
export function tokenizeTextWithGlossary(text: string): GlossaryTextSegment[] {
  if (!text) return [];
  const segments: GlossaryTextSegment[] = [];
  const seenTermIds = new Set<string>();

  let lastIndex = 0;
  COMBINED_TOKEN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = COMBINED_TOKEN_REGEX.exec(text)) !== null) {
    const fullMatch = match[0];
    const urlMatch = match[1];
    const termMatch = match[2];

    if (urlMatch) {
      // Skip URLs completely without splitting them
      continue;
    }

    if (!termMatch) continue;

    const spec = PATTERN_TO_SPEC.get(termMatch.toLowerCase());
    if (!spec || seenTermIds.has(spec.termId)) {
      continue;
    }

    if (match.index > lastIndex) {
      segments.push({ type: 'text', text: text.slice(lastIndex, match.index) });
    }

    seenTermIds.add(spec.termId);
    segments.push({
      type: 'term',
      text: fullMatch,
      termId: spec.termId,
    });
    lastIndex = match.index + fullMatch.length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', text: text.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ type: 'text', text }];
}
