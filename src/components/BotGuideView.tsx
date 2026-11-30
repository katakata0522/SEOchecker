import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  getAllMergedBotGuides,
  getBotGuideBySlug,
  getBotGuideHref,
} from '../shared/botGuides';
import { BOT_DEFINITIONS } from '../shared/robotsParser';
import type { BotRole } from '../shared/types';
import { BotDetailPage } from './BotDetailPage';
import { RichGlossaryText, TermTooltip } from './TermTooltip';

interface BotGuideViewProps {
  selectedBotSlug: string | null;
  hasActiveReport: boolean;
  onSelectBotSlug: (slug: string | null) => void;
  onOpenRobotsGenerator: () => void;
  onBackToReport: () => void;
}

const ROLE_GUIDE: { role: BotRole; label: string; summary: string; defaultAction: string }[] = [
  {
    role: 'search',
    label: '従来検索',
    summary: 'Google検索やBing検索にサイトを載せるための土台となる基本ボット。',
    defaultAction: '原則「許可」必須',
  },
  {
    role: 'ai-search',
    label: 'AI検索・引用',
    summary: 'ChatGPT検索やPerplexityの回答にサイト名と出典リンクを載せるためのボット。',
    defaultAction: '集客したいなら「許可」推奨',
  },
  {
    role: 'ai-user',
    label: 'ユーザー操作時取得',
    summary: '人間がチャットにURLを貼って「要約して」と頼んだ瞬間に開くお使いボット。',
    defaultAction: '通常は「許可」推奨',
  },
  {
    role: 'ai-training',
    label: 'AI学習・生成AI利用',
    summary: '将来のAIモデルの学習教材として使うかどうかを決めるボット・制御トークン。',
    defaultAction: '方針で選択（拒否も可）',
  },
];

export function BotGuideView({
  selectedBotSlug,
  hasActiveReport,
  onSelectBotSlug,
  onOpenRobotsGenerator,
  onBackToReport,
}: BotGuideViewProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | BotRole>('all');

  if (selectedBotSlug) {
    const merged = getBotGuideBySlug(selectedBotSlug);
    if (merged) {
      return (
        <BotDetailPage
          key={merged.guide.slug}
          merged={merged}
          hasActiveReport={hasActiveReport}
          onSelectBotSlug={onSelectBotSlug}
          onOpenRobotsGenerator={onOpenRobotsGenerator}
          onBackToReport={onBackToReport}
        />
      );
    }
  }

  const allMerged = getAllMergedBotGuides();
  const visibleBots =
    roleFilter === 'all'
      ? allMerged
      : allMerged.filter((item) => item.definition.role === roleFilter);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, slug: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onSelectBotSlug(slug);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          AIクローラー・13種ボット詳細ガイド
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
          「このボットって何なの？」「許可しないとどうなるの？」「自分のサイトはどう設定すればいい？」を、バイブコーディングやWeb運営が初めての方にも分かる言葉で13種それぞれ独立ページで解説しています。
        </p>
      </div>

      {/* Beginner & Vibe-Coding 3-Concept Primer */}
      <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="border-b border-slate-200/80 px-6 py-4">
          <h2 className="text-[15.5px] font-bold text-slate-900">
            まず30秒でわかる：AIボットと <TermTooltip termId="robots-txt">robots.txt</TermTooltip> のしくみ
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            用語でつまずきやすい3つの言葉だけ、日常の例えで整理しています（点線の用語はホバー／タップで解説を表示）。
          </p>
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200/80 md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="p-6">
            <div className="text-xs font-semibold text-[#1D4ED8]">
              01. クローラーと robots.txt って何？
            </div>
            <p className="mt-2 text-[13.5px] leading-[1.8] text-slate-700">
              <RichGlossaryText text="クローラーは人の代わりにサイトを読みに来る自動ロボットです。サイトのいちばん上（/robots.txt）に立ち入りルールを書けますが、何も書かなければ基本は「全ボット許可」になります。" />
            </p>
          </div>
          <div className="p-6">
            <div className="text-xs font-semibold text-[#1D4ED8]">
              02. なぜボットごとに設定を分けるの？
            </div>
            <p className="mt-2 text-[13.5px] leading-[1.8] text-slate-700">
              <RichGlossaryText text="ロボットは来るときに「名札（User-Agent）」を見せます。学習用の GPTBot と検索用の OAI-SearchBot は名札が別なので、「検索は歓迎・学習だけお断り」と使い分けできます。" />
            </p>
          </div>
          <div className="p-6">
            <div className="text-xs font-semibold text-[#1D4ED8]">
              03. バイブコーディング時の落とし穴
            </div>
            <p className="mt-2 text-[13.5px] leading-[1.8] text-slate-700">
              <RichGlossaryText text="多くのAI検索ボットはJavaScriptを動かさず、サーバーが最初に返すHTMLだけを読みます。ボットを許可していても、画面の中身がSPA（JS描画だけ）だと「ほぼ白紙のページ」に見えてしまいます。" />
            </p>
          </div>
        </div>
      </section>

      {/* 4-Role Architecture Reference + Filterable 13-Bot Index with Individual Page Links */}
      <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-6 py-4.5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              主要検索・AIボット 個別解説ページ一覧（全{BOT_DEFINITIONS.length}種）
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              気になるボットをクリックすると、「正体・許可/拒否の影響・AIが求めること・よくある失敗・設定コード」をまとめた専用解説ページが開きます。
            </p>
          </div>

          <div
            role="group"
            aria-label="解説テーブル役割フィルタ"
            className="flex flex-wrap lg:flex-nowrap items-center gap-1 rounded-lg bg-slate-100 p-1 self-start lg:self-auto shrink-0"
          >
            {(
              [
                { id: 'all', label: `すべて(${BOT_DEFINITIONS.length})` },
                { id: 'search', label: '従来検索' },
                { id: 'ai-search', label: 'AI検索' },
                { id: 'ai-user', label: 'ユーザー取得' },
                { id: 'ai-training', label: 'AI学習' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRoleFilter(opt.id)}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  roleFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 4-Column Role Quick Explainer */}
        <div className="grid grid-cols-1 divide-y divide-slate-100 border-b border-slate-200/80 bg-slate-50/50 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          {ROLE_GUIDE.map((item, idx) => {
            const count = BOT_DEFINITIONS.filter((b) => b.role === item.role).length;
            return (
              <div key={item.role} className="px-5 py-4">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-slate-900">
                    {idx + 1}. {item.label}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-400">{count}種</span>
                </div>
                <p className="mt-1.5 text-[12.5px] leading-[1.7] text-slate-600">
                  {item.summary}
                </p>
                <div className="mt-2 text-[11.5px] font-semibold text-slate-700">
                  目安：{item.defaultAction}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table Header */}
        <div className="hidden border-b border-slate-200/80 bg-slate-50/70 px-6 py-3 text-xs font-semibold text-slate-500 md:grid md:grid-cols-12 md:gap-4">
          <div className="md:col-span-3">User-Agent / 名称</div>
          <div className="md:col-span-2">役割・方針目安</div>
          <div className="md:col-span-5">ひとことで言うと</div>
          <div className="md:col-span-2 text-right">詳細ガイド</div>
        </div>

        {/* Responsive Bot Directory Rows with Real Individual Page Links */}
        <div className="divide-y divide-slate-100">
          {visibleBots.map(({ definition, guide }) => {
            const policyTone =
              guide.defaultPolicyBadge === 'allow-recommended'
                ? 'text-emerald-700'
                : 'text-amber-700';

            return (
              <div
                key={definition.userAgent}
                className="grid grid-cols-1 gap-2.5 px-5 py-4.5 transition-colors hover:bg-slate-50/75 sm:px-6 md:grid-cols-12 md:items-center md:gap-4"
              >
                <div className="md:col-span-3">
                  <a
                    href={getBotGuideHref(guide.slug)}
                    onClick={(e) => handleLinkClick(e, guide.slug)}
                    className="font-mono text-[14px] font-bold text-slate-900 hover:text-[#1D4ED8] hover:underline"
                  >
                    {definition.userAgent}
                  </a>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {definition.name} · {definition.provider}
                  </div>
                </div>

                <div className="md:col-span-2 text-xs">
                  <div className="font-semibold text-slate-700">{definition.roleLabel}</div>
                  <div className={`mt-0.5 font-medium ${policyTone}`}>
                    {guide.defaultPolicyLabel}
                  </div>
                </div>

                <div className="md:col-span-5 text-[13.5px] leading-[1.7] text-slate-700">
                  <RichGlossaryText text={guide.oneLineSummary} />
                </div>

                <div className="md:col-span-2 md:text-right">
                  <a
                    href={getBotGuideHref(guide.slug)}
                    onClick={(e) => handleLinkClick(e, guide.slug)}
                    aria-label={`${definition.userAgent}（${definition.name}）の詳しい解説ページを読む`}
                    className="inline-flex min-h-[36px] items-center gap-1 text-[13px] font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
                  >
                    解説ページを読む
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Honest Scope & Principle Split */}
      <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="grid grid-cols-1 divide-y divide-slate-200/80 md:grid-cols-2 md:divide-x md:divide-y-0">
          <div className="p-7">
            <h2 className="text-[15.5px] font-bold text-slate-900">
              このツールが確認できる事実（技術チェック）
            </h2>
            <ul className="mt-3.5 space-y-3 text-[13.5px] leading-[1.75] text-slate-600">
              <li>
                <strong className="text-slate-900">1. ボット別の巡回可否（{BOT_DEFINITIONS.length}種）：</strong>
                <RichGlossaryText text="robots.txt を RFC 9309 の優先順位ルールで解析し、「従来検索」「AI検索・引用」「ユーザー操作時取得」「AI学習・生成AI利用」の4区分で許可状態を判定します。" />
              </li>
              <li>
                <strong className="text-slate-900">2. JSなしでの本文読取可否：</strong>
                <RichGlossaryText text="JavaScriptを実行しないクローラーが見る素のHTMLから本文を抽出し、SPAによる白紙リスクを可視化します。" />
              </li>
              <li>
                <strong className="text-slate-900">3. 基礎SEO（必須5＋推奨5）と構造化データ：</strong>
                <RichGlossaryText text="titleタグ・meta description・canonical・noindex・見出し階層・OGP・JSON-LD構文・sitemap.xml・llms.txt の設置事実を確認します。" />
              </li>
            </ul>
          </div>

          <div className="p-7">
            <h2 className="text-[15.5px] font-bold text-slate-900">
              このツールが保証しないこと（誠実な線引き）
            </h2>
            <ul className="mt-3.5 space-y-3 text-[13.5px] leading-[1.75] text-slate-600">
              <li>
                <strong className="text-slate-900">・検索順位やAI引用の保証：</strong>
                技術設定を整えても、実際の検索順位やAI回答での引用有無はコンテンツ内容や検索意図に依存します。
              </li>
              <li>
                <strong className="text-slate-900">・robots.txt の反映時間と限界：</strong>
                robots.txt の変更反映には最大24時間ほどかかる場合があり、仕様を守らない悪意あるスクレイパーを強制遮断するセキュリティ機能ではありません。
              </li>
              <li>
                <strong className="text-slate-900">・WAF保護や非HTML応答の扱い：</strong>
                <RichGlossaryText text="Cloudflare等のWAFで自動取得が制限されたページや4xx/5xx応答は無理に採点せず「未計測」とし、ドメイン単位の robots.txt・llms.txt のみ表示します。" />
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
