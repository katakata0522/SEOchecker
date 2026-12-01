import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, Info, Plus, Trash2 } from 'lucide-react';
import {
  copyTextToClipboard,
  downloadTextFile,
  generateJsonLdSnippet,
  generateLlmsTxt,
  generateMetaTagsSnippet,
  generateSpaFixPrompt,
  recommendGeneratorTab,
  type SpaFrameworkId,
} from '../shared/generators';
import { RichGlossaryText, TermTooltip } from './TermTooltip';
import {
  BOT_DEFINITIONS,
  extractWildcardDisallowPaths,
  generateRobotsTxt,
  getPresetBotPolicies,
} from '../shared/robotsParser';
import type {
  BotRole,
  GeneratorTabId,
  InspectionReport,
  JsonLdGeneratorConfig,
  JsonLdTemplateType,
  LlmsGeneratorConfig,
  MetaTagGeneratorConfig,
  RobotsGeneratorConfig,
  RobotsPresetId,
} from '../shared/types';

interface FixCodeGeneratorProps {
  seedReport: InspectionReport | null;
  initialTab?: GeneratorTabId;
}

const AI_BOT_GROUPS: { role: Exclude<BotRole, 'search'>; heading: string; note: string }[] = [
  {
    role: 'ai-search',
    heading: 'AI検索・引用ボット（検索結果への掲載・出典リンク用）',
    note: 'AI検索の回答にサイト名・URLを表示させたい場合は「許可」にします。',
  },
  {
    role: 'ai-user',
    heading: 'ユーザー操作時取得ボット（URL質問時のリアルタイム取得）',
    note: '利用者がURLを指定して要約等を依頼した際のアクセスを制御します。',
  },
  {
    role: 'ai-training',
    heading: 'AI学習・生成AI利用ボット',
    note: '基盤モデルの学習や生成AIデータ利用を控えたい場合は「拒否」にします。',
  },
];

export function FixCodeGenerator({ seedReport, initialTab }: FixCodeGeneratorProps) {
  const [tab, setTab] = useState<GeneratorTabId>(initialTab ?? 'robots');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [inheritedDisallowCount, setInheritedDisallowCount] = useState<number | null>(null);
  const [hasExistingRobots, setHasExistingRobots] = useState(false);
  const [spaFramework, setSpaFramework] = useState<SpaFrameworkId>('vite-react');

  const [robotsConfig, setRobotsConfig] = useState<RobotsGeneratorConfig>({
    preset: 'block-training-allow-search',
    botPolicies: getPresetBotPolicies('block-training-allow-search'),
    disallowPaths: [],
    sitemapUrl: 'https://example.com/sitemap.xml',
    includeComments: false,
  });
  const [disallowInput, setDisallowInput] = useState('');

  const [metaConfig, setMetaConfig] = useState<MetaTagGeneratorConfig>({
    title: 'SEO・AI検索クローラー対応ガイド | マイWebサイト',
    description: '検索エンジンとAIボットの巡回設定、初期HTML出力、SNS共有タグの基本をまとめた解説ページです。',
    canonicalUrl: 'https://example.com/guide',
    ogImageUrl: 'https://example.com/og-image.jpg',
    siteName: 'マイWebサイト',
    twitterCard: 'summary_large_image',
  });

  const [llmsConfig, setLlmsConfig] = useState<LlmsGeneratorConfig>({
    siteName: 'マイWebサイト',
    siteSummary: 'サービスの特長・主要ガイド・よくある質問をまとめた公式サイトです。',
    siteOrigin: 'https://example.com',
    pages: [
      { title: 'サービス概要', url: '/about', description: '提供機能と料金プランの案内' },
      { title: '使い方ガイド', url: '/docs', description: '初期設定から活用方法まで' },
      { title: 'よくある質問', url: '/faq', description: '導入前後の疑問と回答' },
    ],
  });

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [jsonLdConfig, setJsonLdConfig] = useState<JsonLdGeneratorConfig>({
    template: 'Article',
    siteName: 'マイWebサイト',
    siteUrl: 'https://example.com/article/sample',
    logoUrl: 'https://example.com/logo.png',
    articleHeadline: 'SEOとAIクローラー対応のチェックポイント',
    articleDescription: '検索エンジンとAIボットの巡回設定を分かりやすくまとめた技術ガイド。',
    articleImageUrl: 'https://example.com/og-image.jpg',
    authorName: '運営チーム',
    datePublished: todayIso,
    dateModified: todayIso,
    productName: 'エルゴノミック デスク（幅120cm）',
    productDescription: '在宅ワーク向けに高さを調整できる天然木天板のワークデスク。',
    productImageUrl: 'https://example.com/images/desk.jpg',
    productPrice: '49800',
    productCurrency: 'JPY',
    productAvailability: 'InStock',
    breadcrumbs: [
      { name: 'ホーム', url: 'https://example.com/' },
      { name: '商品一覧', url: 'https://example.com/products/' },
      { name: 'エルゴノミック デスク', url: 'https://example.com/products/desk' },
    ],
    faqs: [
      {
        question: 'AI学習ボットを拒否するとGoogle検索にも出なくなりますか？',
        answer: 'Google-ExtendedやGPTBotなど学習用ボットを拒否しても、GooglebotやOAI-SearchBotを許可していれば検索掲載の対象に残ります。',
      },
      {
        question: 'llms.txtの設置は必須ですか？',
        answer: '必須ではありません。AIエージェント向けにサイトの主要ページを案内する任意の補助ファイルとして活用されています。',
      },
    ],
  });

  const recommendation = useMemo(
    () => (seedReport ? recommendGeneratorTab(seedReport) : null),
    [seedReport]
  );

  // Sync generator defaults and smart initial tab whenever seedReport changes
  useEffect(() => {
    if (!seedReport) {
      setInheritedDisallowCount(null);
      setHasExistingRobots(false);
      return;
    }

    if (initialTab) {
      setTab(initialTab);
    } else if (recommendation) {
      setTab(recommendation.tab);
    }

    const origin = seedReport.origin || 'https://example.com';
    const title = seedReport.meta.title || origin.replace(/^https?:\/\//, '');
    const desc =
      seedReport.meta.description ||
      `${title}の公式情報・主要コンテンツをまとめたページです。`;
    const ogImg =
      seedReport.meta.ogImage && /^https?:\/\//i.test(seedReport.meta.ogImage)
        ? seedReport.meta.ogImage
        : `${origin}/og-image.jpg`;

    // Safely inherit existing User-agent: * Disallow rules instead of overwriting with hardcoded /admin/
    const existingDisallows = seedReport.robots.found
      ? extractWildcardDisallowPaths(seedReport.robots.rawSnippet)
      : [];
    setHasExistingRobots(seedReport.robots.found);
    setInheritedDisallowCount(seedReport.robots.found ? existingDisallows.length : null);
    setDisallowInput(existingDisallows.join('\n'));

    setRobotsConfig((prev) => ({
      ...prev,
      disallowPaths: existingDisallows,
      sitemapUrl: seedReport.robots.sitemaps[0] ?? `${origin}/sitemap.xml`,
    }));

    setMetaConfig({
      title: title.slice(0, 70),
      description: desc.slice(0, 160),
      canonicalUrl: seedReport.finalUrl,
      ogImageUrl: ogImg,
      siteName: title.slice(0, 40),
      twitterCard:
        seedReport.meta.twitterCard === 'summary' ? 'summary' : 'summary_large_image',
    });

    setLlmsConfig((prev) => ({
      ...prev,
      siteName: title.slice(0, 60),
      siteSummary: desc.slice(0, 140),
      siteOrigin: origin,
      pages: [
        {
          title: title.slice(0, 40),
          url: seedReport.finalUrl,
          description: desc.slice(0, 80),
        },
        ...prev.pages.slice(1),
      ],
    }));

    // Build sensible breadcrumbs from finalUrl path segments
    let crumbList = [
      { name: 'ホーム', url: `${origin}/` },
      { name: title.slice(0, 32), url: seedReport.finalUrl },
    ];
    try {
      const u = new URL(seedReport.finalUrl);
      const segs = u.pathname.split('/').filter(Boolean);
      if (segs.length >= 2) {
        crumbList = [
          { name: 'ホーム', url: `${origin}/` },
          { name: segs[0], url: `${origin}/${segs[0]}/` },
          { name: title.slice(0, 32), url: seedReport.finalUrl },
        ];
      }
    } catch {
      // Keep default 2-item breadcrumb
    }

    const looksLikeProduct = /\/(product|products|item|items|shop)\b/i.test(seedReport.finalUrl);

    setJsonLdConfig((prev) => ({
      ...prev,
      template: looksLikeProduct ? 'Product' : prev.template,
      siteName: title.slice(0, 60),
      siteUrl: seedReport.finalUrl,
      logoUrl: ogImg,
      articleHeadline: title.slice(0, 90),
      articleDescription: desc.slice(0, 160),
      articleImageUrl: ogImg,
      productName: title.slice(0, 60),
      productDescription: desc.slice(0, 160),
      productImageUrl: ogImg,
      breadcrumbs: crumbList,
    }));
  }, [seedReport, initialTab, recommendation]);

  const generatedRobots = useMemo(
    () =>
      generateRobotsTxt({
        ...robotsConfig,
        disallowPaths: disallowInput.split('\n'),
      }),
    [robotsConfig, disallowInput]
  );

  const generatedMeta = useMemo(() => generateMetaTagsSnippet(metaConfig), [metaConfig]);
  const generatedLlms = useMemo(() => generateLlmsTxt(llmsConfig), [llmsConfig]);
  const generatedJsonLd = useMemo(() => generateJsonLdSnippet(jsonLdConfig), [jsonLdConfig]);
  const generatedSpaPrompt = useMemo(
    () =>
      generateSpaFixPrompt({
        framework: spaFramework,
        targetUrl: seedReport?.finalUrl ?? metaConfig.canonicalUrl,
        pageTitle: seedReport?.meta.title || metaConfig.title,
        mainCharCount:
          seedReport?.rawText.mainContentCharCount ??
          seedReport?.rawText.visibleCharCount ??
          0,
      }),
    [spaFramework, seedReport, metaConfig.canonicalUrl, metaConfig.title]
  );

  const activeCode =
    tab === 'robots'
      ? generatedRobots
      : tab === 'meta'
        ? generatedMeta
        : tab === 'llms'
          ? generatedLlms
          : tab === 'spa'
            ? generatedSpaPrompt
            : generatedJsonLd;

  const activeFilename =
    tab === 'robots'
      ? 'robots.txt'
      : tab === 'meta'
        ? 'head-meta-tags.html'
        : tab === 'llms'
          ? 'llms.txt'
          : tab === 'spa'
            ? 'spa-ssr-fix-prompt.md'
            : 'structured-data.html';

  const codeLines = useMemo(() => activeCode.replace(/\n$/, '').split('\n'), [activeCode]);

  const robotsTally = useMemo(() => {
    const aiBots = BOT_DEFINITIONS.filter((b) => b.role !== 'search');
    let allowed = 0;
    let disallowed = 0;
    for (const bot of aiBots) {
      if ((robotsConfig.botPolicies[bot.userAgent] ?? 'allow') === 'disallow') {
        disallowed += 1;
      } else {
        allowed += 1;
      }
    }
    return { allowed, disallowed };
  }, [robotsConfig.botPolicies]);

  const handleApplyRobotsPreset = (preset: Exclude<RobotsPresetId, 'custom'>) => {
    setRobotsConfig((prev) => ({
      ...prev,
      preset,
      botPolicies: getPresetBotPolicies(preset),
    }));
  };

  const handleToggleBotPolicy = (ua: string, next: 'allow' | 'disallow') => {
    setRobotsConfig((prev) => ({
      ...prev,
      preset: 'custom',
      botPolicies: { ...prev.botPolicies, [ua]: next },
    }));
  };

  const handleCopyCode = async () => {
    const copied = await copyTextToClipboard(activeCode);
    if (copied) {
      setCopiedKey(tab);
      window.setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  const handleDownloadCode = () => {
    downloadTextFile(activeFilename, activeCode);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            修正コード・設定ファイル生成
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            <RichGlossaryText text="診断で見つかった不足点に合わせて、そのまま貼れる robots.txt・<title>等のメタタグ・JSON-LD・llms.txt・SPA対策プロンプトを作成します。" />
          </p>
        </div>

        <div
          role="tablist"
          aria-label="生成ファイル切替"
          className="flex flex-wrap sm:flex-nowrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 self-start"
        >
          {(
            [
              { id: 'robots', label: 'robots.txt' },
              { id: 'meta', label: '<head>メタタグ' },
              { id: 'jsonld', label: 'JSON-LD' },
              { id: 'llms', label: 'llms.txt' },
              { id: 'spa', label: 'SPA / SSR対策' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-[38px] rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white text-[#1D4ED8] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {seedReport && recommendation && (
        <div className="rounded-lg border border-slate-200/90 bg-white px-4 py-3 text-xs leading-relaxed text-slate-700">
          <span className="font-mono font-semibold text-slate-900">{seedReport.origin}</span>：
          <RichGlossaryText
            text={
              initialTab === 'spa' && tab === 'spa'
                ? `初期HTMLの本文が不足しているため、SPA / SSR対策の修正プロンプトタブを開きました。${
                    recommendation.tab === 'robots'
                      ? '（あわせて robots.txt タブのAI検索ボット許可設定も確認してください）'
                      : ''
                  }`
                : recommendation.reason
            }
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Configuration Controls */}
        <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-6 space-y-5">
          {tab === 'robots' && (
            <>
              {hasExistingRobots && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-3 text-xs leading-relaxed text-amber-950">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <div>
                    <strong className="font-semibold">既存 robots.txt の上書きにご注意ください：</strong>
                    {inheritedDisallowCount && inheritedDisallowCount > 0
                      ? `既存の共通 Disallow ルール（${inheritedDisallowCount}件）を下欄へ引き継ぎました。`
                      : '既存の共通 Disallow ルールは検出されませんでした。'}
                    個別のボット設定や既存ルールがある場合は、丸ごと差し替えず差分を追記してください。
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-700">方針プリセット</div>
                  <div className="font-mono text-[11px] tabular-nums text-slate-500">
                    AIボット: 許可 {robotsTally.allowed} · 拒否 {robotsTally.disallowed}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'block-training-allow-search', label: 'よくある構成：学習拒否 × AI検索許可' },
                      { id: 'allow-all', label: 'すべて許可' },
                      { id: 'block-all-ai', label: '全AIボット拒否（従来検索のみ）' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleApplyRobotsPreset(p.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                        robotsConfig.preset === p.id
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                {AI_BOT_GROUPS.map((group) => {
                  const bots = BOT_DEFINITIONS.filter((b) => b.role === group.role);
                  return (
                    <div key={group.role}>
                      <div className="text-xs font-semibold text-slate-800">{group.heading}</div>
                      <p className="mt-0.5 text-[11px] text-slate-500">{group.note}</p>
                      <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200/90">
                        {bots.map((bot) => {
                          const policy = robotsConfig.botPolicies[bot.userAgent] ?? 'allow';
                          return (
                            <div
                              key={bot.userAgent}
                              className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900">
                                  {bot.name}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500">
                                  {bot.userAgent} · {bot.provider}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleBotPolicy(bot.userAgent, 'allow')}
                                  className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                                    policy === 'allow'
                                      ? 'bg-white text-emerald-700 shadow-xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  許可
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleBotPolicy(bot.userAgent, 'disallow')}
                                  className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                                    policy === 'disallow'
                                      ? 'bg-white text-red-700 shadow-xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  拒否
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="robots-sitemap" className="block text-xs font-semibold text-slate-700">
                    Sitemap URL
                  </label>
                  <input
                    id="robots-sitemap"
                    type="url"
                    value={robotsConfig.sitemapUrl}
                    onChange={(e) =>
                      setRobotsConfig((prev) => ({ ...prev, sitemapUrl: e.target.value }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="robots-disallow" className="block text-xs font-semibold text-slate-700">
                    共通で除外するパス（1行1パス・任意）
                  </label>
                  <textarea
                    id="robots-disallow"
                    rows={2}
                    value={disallowInput}
                    placeholder={'/wp-admin/\n/cart/'}
                    onChange={(e) => setDisallowInput(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(robotsConfig.includeComments)}
                  onChange={(e) =>
                    setRobotsConfig((prev) => ({ ...prev, includeComments: e.target.checked }))
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                />
                <span>セクション見出しの英語コメント行を含める</span>
              </label>

              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-3 text-[11.5px] leading-relaxed text-slate-600">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                <p>
                  反映には各クローラー側で最大24時間ほどかかる場合があります。なお robots.txt は仕様を守るボットへの意思表示であり、非公開ページの保護には認証やアクセス制御を併用してください。
                </p>
              </div>
            </>
          )}

          {tab === 'meta' && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-slate-600">
                <RichGlossaryText text="Google検索の見出し・meta description、正規URL（canonical）、X・LINE共有カード（OGP）をまとめて生成します。管理画面がある場合は各欄の文言をそのまま転記しても使えます。" />
              </p>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="meta-title" className="text-xs font-semibold text-slate-700">
                    ページタイトル（<TermTooltip termId="title-tag">&lt;title&gt;</TermTooltip>）
                  </label>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      metaConfig.title.length >= 10 && metaConfig.title.length <= 65
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {metaConfig.title.length}文字（基準 10〜65 / 推奨 30〜60）
                  </span>
                </div>
                <input
                  id="meta-title"
                  type="text"
                  value={metaConfig.title}
                  onChange={(e) => setMetaConfig((prev) => ({ ...prev, title: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="meta-desc" className="text-xs font-semibold text-slate-700">
                    ページ説明文（meta description）
                  </label>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      metaConfig.description.length >= 50 && metaConfig.description.length <= 160
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {metaConfig.description.length}文字（目安 60〜160）
                  </span>
                </div>
                <textarea
                  id="meta-desc"
                  rows={3}
                  value={metaConfig.description}
                  onChange={(e) =>
                    setMetaConfig((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="meta-canonical" className="block text-xs font-semibold text-slate-700">
                  正規URL（canonical / og:url）
                </label>
                <input
                  id="meta-canonical"
                  type="url"
                  value={metaConfig.canonicalUrl}
                  onChange={(e) =>
                    setMetaConfig((prev) => ({ ...prev, canonicalUrl: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="meta-og-image" className="block text-xs font-semibold text-slate-700">
                  SNS共有画像URL（og:image・https:// から始まる絶対URL）
                </label>
                <input
                  id="meta-og-image"
                  type="url"
                  value={metaConfig.ogImageUrl}
                  onChange={(e) =>
                    setMetaConfig((prev) => ({ ...prev, ogImageUrl: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="meta-site-name" className="block text-xs font-semibold text-slate-700">
                    サイト名（og:site_name・任意）
                  </label>
                  <input
                    id="meta-site-name"
                    type="text"
                    value={metaConfig.siteName}
                    onChange={(e) =>
                      setMetaConfig((prev) => ({ ...prev, siteName: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="meta-twitter-card" className="block text-xs font-semibold text-slate-700">
                    X（Twitter）カード形式
                  </label>
                  <select
                    id="meta-twitter-card"
                    value={metaConfig.twitterCard}
                    onChange={(e) =>
                      setMetaConfig((prev) => ({
                        ...prev,
                        twitterCard: e.target.value as 'summary_large_image' | 'summary',
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  >
                    <option value="summary_large_image">summary_large_image（大画像）</option>
                    <option value="summary">summary（小サムネイル）</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {tab === 'llms' && (
            <>
              <div className="space-y-3">
                <div>
                  <label htmlFor="llms-site-name" className="block text-xs font-semibold text-slate-700">
                    サイト名（# 見出し）
                  </label>
                  <input
                    id="llms-site-name"
                    type="text"
                    value={llmsConfig.siteName}
                    onChange={(e) =>
                      setLlmsConfig((prev) => ({ ...prev, siteName: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="llms-origin" className="block text-xs font-semibold text-slate-700">
                    ベースURL
                  </label>
                  <input
                    id="llms-origin"
                    type="url"
                    value={llmsConfig.siteOrigin}
                    onChange={(e) =>
                      setLlmsConfig((prev) => ({ ...prev, siteOrigin: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="llms-summary" className="block text-xs font-semibold text-slate-700">
                    サイト要約（1〜2文）
                  </label>
                  <textarea
                    id="llms-summary"
                    rows={2}
                    value={llmsConfig.siteSummary}
                    onChange={(e) =>
                      setLlmsConfig((prev) => ({ ...prev, siteSummary: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    AIに案内する主要ページ
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLlmsConfig((prev) => ({
                        ...prev,
                        pages: [...prev.pages, { title: '', url: '/', description: '' }],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    行を追加
                  </button>
                </div>

                <div className="mt-2 space-y-2.5">
                  {llmsConfig.pages.map((page, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="ページ名"
                          aria-label={`ページ名 ${idx + 1}`}
                          value={page.title}
                          onChange={(e) => {
                            const next = [...llmsConfig.pages];
                            next[idx] = { ...next[idx], title: e.target.value };
                            setLlmsConfig((prev) => ({ ...prev, pages: next }));
                          }}
                          className="w-1/2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                        <input
                          type="text"
                          placeholder="/path または https://..."
                          aria-label={`ページURL ${idx + 1}`}
                          value={page.url}
                          onChange={(e) => {
                            const next = [...llmsConfig.pages];
                            next[idx] = { ...next[idx], url: e.target.value };
                            setLlmsConfig((prev) => ({ ...prev, pages: next }));
                          }}
                          className="w-1/2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setLlmsConfig((prev) => ({
                              ...prev,
                              pages: prev.pages.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label={`ページ行 ${idx + 1} を削除`}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="このページの簡潔な説明"
                        aria-label={`ページ説明 ${idx + 1}`}
                        value={page.description}
                        onChange={(e) => {
                          const next = [...llmsConfig.pages];
                          next[idx] = { ...next[idx], description: e.target.value };
                          setLlmsConfig((prev) => ({ ...prev, pages: next }));
                        }}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'jsonld' && (
            <>
              <div>
                <div className="text-xs font-semibold text-slate-700">テンプレート種別</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'Article', label: 'Article（記事）' },
                      { id: 'Product', label: 'Product（商品）' },
                      { id: 'FAQPage', label: 'FAQPage（Q&A）' },
                      { id: 'Organization', label: 'Organization（組織）' },
                      { id: 'BreadcrumbList', label: 'BreadcrumbList（パンくず）' },
                    ] as { id: JsonLdTemplateType; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setJsonLdConfig((prev) => ({ ...prev, template: t.id }))}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                        jsonLdConfig.template === t.id
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {jsonLdConfig.template === 'Organization' && (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="jsonld-org-name" className="block text-xs font-semibold text-slate-700">
                      組織・サイト名
                    </label>
                    <input
                      id="jsonld-org-name"
                      type="text"
                      value={jsonLdConfig.siteName}
                      onChange={(e) =>
                        setJsonLdConfig((prev) => ({ ...prev, siteName: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="jsonld-org-url" className="block text-xs font-semibold text-slate-700">
                      サイトURL
                    </label>
                    <input
                      id="jsonld-org-url"
                      type="url"
                      value={jsonLdConfig.siteUrl}
                      onChange={(e) =>
                        setJsonLdConfig((prev) => ({ ...prev, siteUrl: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="jsonld-org-logo" className="block text-xs font-semibold text-slate-700">
                      ロゴ画像URL（任意）
                    </label>
                    <input
                      id="jsonld-org-logo"
                      type="url"
                      value={jsonLdConfig.logoUrl}
                      onChange={(e) =>
                        setJsonLdConfig((prev) => ({ ...prev, logoUrl: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                    />
                  </div>
                </div>
              )}

              {jsonLdConfig.template === 'Article' && (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="jsonld-headline" className="block text-xs font-semibold text-slate-700">
                      記事タイトル（headline）
                    </label>
                    <input
                      id="jsonld-headline"
                      type="text"
                      value={jsonLdConfig.articleHeadline}
                      onChange={(e) =>
                        setJsonLdConfig((prev) => ({ ...prev, articleHeadline: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="jsonld-desc" className="block text-xs font-semibold text-slate-700">
                      要約（description）
                    </label>
                    <textarea
                      id="jsonld-desc"
                      rows={2}
                      value={jsonLdConfig.articleDescription}
                      onChange={(e) =>
                        setJsonLdConfig((prev) => ({ ...prev, articleDescription: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="jsonld-article-image" className="block text-xs font-semibold text-slate-700">
                      代表画像URL（image・Google推奨）
                    </label>
                    <input
                      id="jsonld-article-image"
                      type="url"
                      value={jsonLdConfig.articleImageUrl}
                      onChange={(e) =>
                        setJsonLdConfig((prev) => ({ ...prev, articleImageUrl: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="jsonld-author" className="block text-xs font-semibold text-slate-700">
                        著者名
                      </label>
                      <input
                        id="jsonld-author"
                        type="text"
                        value={jsonLdConfig.authorName}
                        onChange={(e) =>
                          setJsonLdConfig((prev) => ({ ...prev, authorName: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="jsonld-pub" className="block text-xs font-semibold text-slate-700">
                        公開元サイト名
                      </label>
                      <input
                        id="jsonld-pub"
                        type="text"
                        value={jsonLdConfig.siteName}
                        onChange={(e) =>
                          setJsonLdConfig((prev) => ({ ...prev, siteName: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="jsonld-date-pub" className="block text-xs font-semibold text-slate-700">
                        公開日
                      </label>
                      <input
                        id="jsonld-date-pub"
                        type="date"
                        value={jsonLdConfig.datePublished}
                        onChange={(e) =>
                          setJsonLdConfig((prev) => ({ ...prev, datePublished: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="jsonld-date-mod" className="block text-xs font-semibold text-slate-700">
                        最終更新日
                      </label>
                      <input
                        id="jsonld-date-mod"
                        type="date"
                        value={jsonLdConfig.dateModified}
                        onChange={(e) =>
                          setJsonLdConfig((prev) => ({ ...prev, dateModified: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {jsonLdConfig.template === 'Product' && (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="jsonld-prod-name" className="block text-xs font-semibold text-slate-700">
                      商品名（name）
                    </label>
                    <input
                      id="jsonld-prod-name"
                      type="text"
                      value={jsonLdConfig.productName}
                      onChange={(e) =>
                        setJsonLdConfig((prev) => ({ ...prev, productName: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="jsonld-prod-desc" className="block text-xs font-semibold text-slate-700">
                      商品説明（description）
                    </label>
                    <textarea
                      id="jsonld-prod-desc"
                      rows={2}
                      value={jsonLdConfig.productDescription}
                      onChange={(e) =>
                        setJsonLdConfig((prev) => ({ ...prev, productDescription: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="jsonld-prod-img" className="block text-xs font-semibold text-slate-700">
                      商品画像URL（image）
                    </label>
                    <input
                      id="jsonld-prod-img"
                      type="url"
                      value={jsonLdConfig.productImageUrl}
                      onChange={(e) =>
                        setJsonLdConfig((prev) => ({ ...prev, productImageUrl: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="jsonld-prod-price" className="block text-xs font-semibold text-slate-700">
                        価格（数値）
                      </label>
                      <input
                        id="jsonld-prod-price"
                        type="text"
                        inputMode="numeric"
                        value={jsonLdConfig.productPrice}
                        onChange={(e) =>
                          setJsonLdConfig((prev) => ({ ...prev, productPrice: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="jsonld-prod-currency" className="block text-xs font-semibold text-slate-700">
                        通貨
                      </label>
                      <input
                        id="jsonld-prod-currency"
                        type="text"
                        value={jsonLdConfig.productCurrency}
                        onChange={(e) =>
                          setJsonLdConfig((prev) => ({ ...prev, productCurrency: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="jsonld-prod-avail" className="block text-xs font-semibold text-slate-700">
                        在庫状態
                      </label>
                      <select
                        id="jsonld-prod-avail"
                        value={jsonLdConfig.productAvailability}
                        onChange={(e) =>
                          setJsonLdConfig((prev) => ({
                            ...prev,
                            productAvailability: e.target.value as 'InStock' | 'OutOfStock' | 'PreOrder',
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                      >
                        <option value="InStock">在庫あり</option>
                        <option value="OutOfStock">在庫切れ</option>
                        <option value="PreOrder">予約受付中</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {jsonLdConfig.template === 'BreadcrumbList' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">階層リスト（上位から順）</span>
                    <button
                      type="button"
                      onClick={() =>
                        setJsonLdConfig((prev) => ({
                          ...prev,
                          breadcrumbs: [...prev.breadcrumbs, { name: '', url: '' }],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      階層を追加
                    </button>
                  </div>
                  {jsonLdConfig.breadcrumbs.map((crumb, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5"
                    >
                      <span className="w-5 shrink-0 font-mono text-[11px] text-slate-400">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        placeholder="階層名"
                        aria-label={`パンくず名 ${idx + 1}`}
                        value={crumb.name}
                        onChange={(e) => {
                          const next = [...jsonLdConfig.breadcrumbs];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setJsonLdConfig((prev) => ({ ...prev, breadcrumbs: next }));
                        }}
                        className="w-2/5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                      <input
                        type="url"
                        placeholder="https://example.com/..."
                        aria-label={`パンくずURL ${idx + 1}`}
                        value={crumb.url}
                        onChange={(e) => {
                          const next = [...jsonLdConfig.breadcrumbs];
                          next[idx] = { ...next[idx], url: e.target.value };
                          setJsonLdConfig((prev) => ({ ...prev, breadcrumbs: next }));
                        }}
                        className="w-3/5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setJsonLdConfig((prev) => ({
                            ...prev,
                            breadcrumbs: prev.breadcrumbs.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label={`パンくず ${idx + 1} を削除`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {jsonLdConfig.template === 'FAQPage' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">質問と回答のペア</span>
                    <button
                      type="button"
                      onClick={() =>
                        setJsonLdConfig((prev) => ({
                          ...prev,
                          faqs: [...prev.faqs, { question: '', answer: '' }],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Q&Aを追加
                    </button>
                  </div>
                  {jsonLdConfig.faqs.map((faq, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="質問文（Q）"
                          aria-label={`質問 ${idx + 1}`}
                          value={faq.question}
                          onChange={(e) => {
                            const next = [...jsonLdConfig.faqs];
                            next[idx] = { ...next[idx], question: e.target.value };
                            setJsonLdConfig((prev) => ({ ...prev, faqs: next }));
                          }}
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setJsonLdConfig((prev) => ({
                              ...prev,
                              faqs: prev.faqs.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label={`FAQ ${idx + 1} を削除`}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        placeholder="回答文（A）"
                        aria-label={`回答 ${idx + 1}`}
                        value={faq.answer}
                        onChange={(e) => {
                          const next = [...jsonLdConfig.faqs];
                          next[idx] = { ...next[idx], answer: e.target.value };
                          setJsonLdConfig((prev) => ({ ...prev, faqs: next }));
                        }}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'spa' && (
            <div className="space-y-4">
              <p className="text-xs leading-[1.75] text-slate-600">
                <RichGlossaryText text="JavaScriptを動かさないAI検索クローラーから見て本文が白紙になる SPA 課題を解決するための、AIコーディングツール（Cursor・Bolt・v0・AI Studio・Claude Code 等）へそのまま貼れる修正依頼プロンプトです。" />
              </p>

              <div>
                <div className="text-xs font-semibold text-slate-700">
                  サイトの制作環境を選択
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: 'vite-react',
                        title: 'Vite + React（バイブコーディング定番）',
                        desc: 'プリレンダリングや初期HTML埋め込みを指示',
                      },
                      {
                        id: 'nextjs',
                        title: 'Next.js（App Router / Pages）',
                        desc: 'Server Component化・SSR出力を指示',
                      },
                      {
                        id: 'astro',
                        title: 'Astro',
                        desc: '静的HTML出力と client:* の見直しを指示',
                      },
                      {
                        id: 'static-cms',
                        title: 'WordPress / Shopify / STUDIO 等',
                        desc: '画像内文字やJS遅延表示の見直しを指示',
                      },
                    ] as { id: SpaFrameworkId; title: string; desc: string }[]
                  ).map((fw) => (
                    <button
                      key={fw.id}
                      type="button"
                      onClick={() => setSpaFramework(fw.id)}
                      className={`rounded-lg border p-3 text-left transition-colors ${
                        spaFramework === fw.id
                          ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div
                        className={`text-xs font-semibold ${
                          spaFramework === fw.id ? 'text-[#1D4ED8]' : 'text-slate-900'
                        }`}
                      >
                        {fw.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{fw.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs leading-[1.75] text-slate-600 space-y-1.5">
                <div className="font-semibold text-slate-800">なぜこれが必要なの？</div>
                <p>
                  <RichGlossaryText text="通常のブラウザでは JavaScript が動いて画面が表示されますが、ChatGPT検索やPerplexity等のAIボットは最初のHTMLだけを読むケースが多く、SPA のままだと中身が空っぽに見えてしまいます。SSR や事前HTML生成に切り替えると確実に読まれるようになります。" />
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right: Sticky Line-Numbered Live Code Preview & Deployment Guide */}
        <div className="min-w-0 space-y-4 lg:col-span-6 lg:sticky lg:top-20 lg:self-start">
          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-slate-900">
                  <span>{activeFilename}</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="font-normal tabular-nums text-slate-500">
                    {codeLines.length}行
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {tab === 'robots'
                    ? 'ドメイン直下（/robots.txt）に配置してください'
                    : tab === 'meta'
                      ? '対象ページの <head> 内に貼り付けてください'
                      : tab === 'llms'
                        ? 'ドメイン直下（/llms.txt）に配置してください（任意）'
                        : tab === 'spa'
                          ? 'お使いのAI開発ツールやエンジニアへそのまま渡せます'
                          : '対象ページの <head> 内に貼り付けてください'}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
                >
                  {copiedKey === tab ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      コピーしました
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      コピー
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCode}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  保存
                </button>
              </div>
            </div>

            <div
              role="region"
              aria-label={`${activeFilename} のコード`}
              tabIndex={0}
              className="max-h-[calc(100vh-340px)] min-h-[340px] overflow-auto bg-[#122238] py-4 font-mono text-[13px] leading-[1.85] text-slate-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300"
            >
              <table className="w-full border-collapse">
                <tbody>
                  {codeLines.map((line, i) => {
                    const isHeading = tab === 'spa' && line.trim().startsWith('#');
                    const isComment = tab !== 'spa' && line.trim().startsWith('#');
                    return (
                      <tr key={i} className="hover:bg-white/[0.03]">
                        <td aria-hidden="true" className="w-10 select-none border-r border-slate-600/70 pl-3 pr-2 text-right align-top text-[12px] tabular-nums text-slate-300">
                          {i + 1}
                        </td>
                        <td
                          className={`pl-3 pr-5 ${
                            tab === 'spa' ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
                          } ${
                            isHeading
                              ? 'font-semibold text-sky-300'
                              : isComment
                                ? 'text-slate-400'
                                : 'text-slate-100'
                          }`}
                        >
                          {line || ' '}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Concise Environment-Specific Placement Guide */}
          <div className="rounded-xl border border-slate-200/90 bg-white px-6 py-5 text-[13px] leading-[1.75] text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="text-[14px] font-bold text-slate-900">
              {tab === 'robots'
                ? 'robots.txt の設置先ガイド'
                : tab === 'meta'
                  ? '<head> メタタグの貼り付け・設定ガイド'
                  : tab === 'llms'
                    ? 'llms.txt の設置先ガイド（任意）'
                    : tab === 'spa'
                      ? 'SPA / SSR対策の進め方ガイド'
                      : 'JSON-LD の貼り付け先ガイド'}
            </div>
            {tab === 'robots' && (
              <ul className="mt-2.5 space-y-2 list-disc pl-4">
                <li>
                  <strong className="font-semibold text-slate-800">WordPress：</strong>
                  Yoast SEO（ツール → ファイルエディター）や Rank Math（一般設定 → robots.txtを編集）から既存内容を確認しつつ追記します。
                </li>
                <li>
                  <strong className="font-semibold text-slate-800">レンタルサーバー / Next.js・Vite等：</strong>
                  <span className="font-mono text-xs text-slate-800">public_html/robots.txt</span> または{' '}
                  <span className="font-mono text-xs text-slate-800">public/robots.txt</span> に配置します。
                </li>
                <li>
                  <strong className="font-semibold text-slate-800">Shopify・STUDIO・Wix・BASE・note 等：</strong>
                  robots.txt を直接編集できない環境では無理に変更せず、「&lt;head&gt;メタタグ」タブでタイトル・説明文・OGPを整えるのが効果的です。
                </li>
              </ul>
            )}
            {tab === 'meta' && (
              <ul className="mt-2.5 space-y-2 list-disc pl-4">
                <li>
                  <strong className="font-semibold text-slate-800">静的HTML / Next.js・Astro等：</strong>
                  対象ページの <span className="font-mono text-xs text-slate-800">&lt;head&gt; 〜 &lt;/head&gt;</span> 内に配置します（既存の重複タグは置き換えてください）。
                </li>
                <li>
                  <strong className="font-semibold text-slate-800">WordPress / Shopify / STUDIO / Wix：</strong>
                  各ページの「SEO設定」「SNS共有設定（OGP）」画面に、上記のタイトル・説明文・画像URLをそのまま入力してください。
                </li>
              </ul>
            )}
            {tab === 'llms' && (
              <ul className="mt-2.5 space-y-2 list-disc pl-4">
                <li>
                  <strong className="font-semibold text-slate-800">配置先：</strong>
                  ドメイン直下（<span className="font-mono text-xs text-slate-800">https://example.com/llms.txt</span>）にUTF-8テキストとして置きます。
                </li>
                <li>
                  <strong className="font-semibold text-slate-800">注意点：</strong>
                  llms.txt は任意規格です。未設置でも検索評価に直接不利にはならず、ルート配置できないクラウドCMSでは対応不要です。
                </li>
              </ul>
            )}
            {tab === 'jsonld' && (
              <ul className="mt-2.5 space-y-2 list-disc pl-4">
                <li>
                  <strong className="font-semibold text-slate-800">静的HTML / Next.js等：</strong>
                  対象ページの <span className="font-mono text-xs text-slate-800">&lt;head&gt; 〜 &lt;/head&gt;</span> 内にそのまま貼り付けます。
                </li>
                <li>
                  <strong className="font-semibold text-slate-800">WordPress / EC管理画面：</strong>
                  「head内カスタムコード」または記事内の「カスタムHTML」ブロックに貼り付けます（SEOプラグイン側で同種のスキーマが自動出力されていないかご確認ください）。
                </li>
              </ul>
            )}
            {tab === 'spa' && (
              <ul className="mt-2.5 space-y-2 list-disc pl-4">
                <li>
                  <strong className="font-semibold text-slate-800">AIコーディングツールをお使いの方：</strong>
                  上のプロンプトをそのままコピーして、Cursor・Bolt・v0・AI Studio 等のチャット欄に貼り付けて実行してください。
                </li>
                <li>
                  <strong className="font-semibold text-slate-800">修正後の確認方法：</strong>
                  公開し直したら CrawlLens で同じURLを再診断し、「初期HTMLのメイン本文」が増えていれば完了です。
                </li>
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
