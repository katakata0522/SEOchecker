import { isCurrentReport, reportTargetLabel, reportUrl } from './shared/reportVersion';
import { pageMetadata } from './shared/pageMetadata';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Code2,
  FileCode2,
  History,
  Loader2,
  Menu,
  Search,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { BotGuideView } from './components/BotGuideView';
import { FixCodeGenerator } from './components/FixCodeGenerator';
import { HistoryView } from './components/HistoryView';
import { InspectionReportView } from './components/InspectionReportView';
import { getBotGuideBySlug, getBotGuideByUserAgent } from './shared/botGuides';
import { recommendGeneratorTab, SAMPLE_REPORTS } from './shared/generators';
import { summarizeRobotsAccess } from './shared/robotsParser';
import { decodeReportSnapshot, extractShareTokenFromHash } from './shared/reportShare';
import type {
  CheckPriority,
  GeneratorTabId,
  HistoryEntry,
  InspectionReport,
  SeoCheckItem,
  WorkspaceSection,
} from './shared/types';
import { normalizeAndValidateInputUrl } from './shared/urlSecurity';

const HISTORY_STORAGE_KEY = 'crawllens_history_v1';
const MAX_HISTORY_ITEMS = 30;
const CRITICAL_CHECK_IDS = new Set(['https', 'indexability', 'title', 'h1', 'no-js-text']);

const SECTION_LABELS: Record<WorkspaceSection, string> = {
  inspector: 'URL診断',
  generator: '修正コード生成',
  history: '診断履歴',
  guide: 'AIボット解説',
};

function BrandMark() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#0F172A" />
      <circle cx="11" cy="11" r="4.5" stroke="#FFFFFF" strokeWidth="2" />
      <path
        d="M14.5 14.5L18.25 18.25"
        stroke="#60A5FA"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="11" cy="11" r="1.25" fill="#60A5FA" />
    </svg>
  );
}

function normalizeStoredReport(raw: InspectionReport): InspectionReport {
  const checks: SeoCheckItem[] = Array.isArray(raw.seoChecks)
    ? raw.seoChecks.map((item) => ({
        ...item,
        priority: (item.priority ??
          (CRITICAL_CHECK_IDS.has(item.id) ? 'critical' : 'recommended')) as CheckPriority,
      }))
    : [];

  const critical = checks.filter((c) => c.priority === 'critical');
  const recommended = checks.filter((c) => c.priority === 'recommended');

  const seoSummary = {
    pass: raw.seoSummary?.pass ?? checks.filter((c) => c.status === 'pass').length,
    warn: raw.seoSummary?.warn ?? checks.filter((c) => c.status === 'warn').length,
    fail: raw.seoSummary?.fail ?? checks.filter((c) => c.status === 'fail').length,
    total: raw.seoSummary?.total ?? checks.length,
    criticalPass:
      raw.seoSummary?.criticalPass ?? critical.filter((c) => c.status === 'pass').length,
    criticalIssues:
      raw.seoSummary?.criticalIssues ??
      critical.filter((c) => c.status === 'fail' || c.status === 'warn').length,
    criticalTotal: raw.seoSummary?.criticalTotal ?? critical.length,
    recommendedPass:
      raw.seoSummary?.recommendedPass ?? recommended.filter((c) => c.status === 'pass').length,
    recommendedHints:
      raw.seoSummary?.recommendedHints ??
      recommended.filter((c) => c.status === 'fail' || c.status === 'warn').length,
    recommendedTotal: raw.seoSummary?.recommendedTotal ?? recommended.length,
  };

  const bots = Array.isArray(raw.robots?.bots) ? raw.robots.bots : [];

  return {
    ...raw,
    htmlUnavailable: Boolean(raw.htmlUnavailable ?? raw.wafBlocked),
    htmlUnavailableReason: raw.htmlUnavailableReason ?? raw.wafNotice ?? null,
    seoChecks: checks,
    seoSummary,
    robots: summarizeRobotsAccess({ ...raw.robots, bots }),
  };
}

function loadHistory(): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is HistoryEntry => Boolean(item && typeof item === 'object' && item.report))
      .map((entry) => {
        const normalizedReport = normalizeStoredReport(entry.report);
        return {
          ...entry,
          htmlUnavailable: Boolean(entry.htmlUnavailable ?? normalizedReport.htmlUnavailable),
          criticalIssues: entry.criticalIssues ?? normalizedReport.seoSummary.criticalIssues,
          aiSearchAllowed: normalizedReport.robots.summary.aiSearchAllowed,
          aiSearchTotal: normalizedReport.robots.summary.aiSearchTotal,
          report: normalizedReport,
        };
      });
  } catch {
    return [];
  }
}

function toHistoryEntry(report: InspectionReport): HistoryEntry {
  return {
    id: report.id,
    inspectedAt: report.inspectedAt,
    finalUrl: report.finalUrl,
    title: report.meta.title || reportTargetLabel(report),
    httpStatus: report.httpStatus,
    wafBlocked: report.wafBlocked,
    htmlUnavailable: report.htmlUnavailable,
    isManual: Boolean(report.isManual),
    seoPass: report.seoSummary.pass,
    seoTotal: report.seoSummary.total,
    criticalIssues: report.seoSummary.criticalIssues,
    aiSearchAllowed: report.robots.summary.aiSearchAllowed,
    aiSearchTotal: report.robots.summary.aiSearchTotal,
    llmsFound: report.llmsTxt.found,
    jsonLdCount: report.jsonLd.validCount,
    report: { ...report, robots: { ...report.robots, sourceText: (report.robots.sourceText?.length ?? 0) > 3000 ? undefined : report.robots.sourceText } },
  };
}

const SAMPLE_MANUAL_ROBOTS = `User-agent: *
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

Sitemap: https://staging.example.jp/sitemap.xml`;

const SAMPLE_MANUAL_HTML = `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>公開前ステージング検証ページ | Example Studio</title>
  <meta name="description" content="公開前のHTMLとrobots.txtをローカル貼り付けで事前検証するためのサンプルページです。" />
  <link rel="canonical" href="https://staging.example.jp/guide" />
  <meta property="og:title" content="公開前ステージング検証ページ" />
  <meta property="og:description" content="公開前のHTMLとrobots.txtを事前検証します。" />
  <meta property="og:image" content="https://staging.example.jp/og.png" />
  <script type="application/ld+json">
    {"@context":"https://schema.org","@type":"Article","headline":"公開前ステージング検証ページ","datePublished":"2026-11-28","author":{"@type":"Person","name":"開発チーム"}}
  </script>
</head>
<body>
  <main>
    <h1>公開前ステージング検証ページ</h1>
    <p>このページはWAF保護下や公開前のテスト環境でも、HTMLソースとrobots.txtを貼り付けるだけで13種のrobots.txt上の指定と基礎SEOを事前確認できる検証例です。JavaScriptを実行しないAI検索ボットからも本文がそのまま読み取れる構成になっています。</p>
  </main>
</body>
</html>`;

const SAMPLE_MANUAL_LLMS = `# Example Studio Docs

> 公開前ステージング検証ページの公式ドキュメント案内です。

## 主要ページ
- [ガイド一覧](https://staging.example.jp/guide): SEOとAIクローラー対応のチェックポイント
- [よくある質問](https://staging.example.jp/faq): 導入前後の疑問と回答`;

function readInitialBotSlugFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('bot');
  if (!raw) return null;
  return getBotGuideBySlug(raw)?.guide.slug ?? getBotGuideByUserAgent(raw)?.guide.slug ?? null;
}

export default function App() {
  const initialBotSlug = readInitialBotSlugFromLocation();
  const [section, setSection] = useState<WorkspaceSection>(initialBotSlug ? 'guide' : 'inspector');
  const [selectedBotSlug, setSelectedBotSlug] = useState<string | null>(initialBotSlug);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [inputMode, setInputMode] = useState<'url' | 'manual'>('url');
  const [urlInput, setUrlInput] = useState('');
  const [manualTargetUrl, setManualTargetUrl] = useState('');
  const [manualRobotsTxt, setManualRobotsTxt] = useState('');
  const [manualHtml, setManualHtml] = useState('');
  const [manualLlmsTxt, setManualLlmsTxt] = useState('');
  const [showManualLlms, setShowManualLlms] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<InspectionReport | null>(null);
  const [isSharedSnapshot, setIsSharedSnapshot] = useState(false);
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);
  const [generatorSeedReport, setGeneratorSeedReport] = useState<InspectionReport | null>(null);
  const [generatorInitialTab, setGeneratorInitialTab] = useState<GeneratorTabId | undefined>(undefined);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());

  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const inspectAbortRef = useRef<AbortController | null>(null);
  const initialQueryHandledRef = useRef(false);
  const pendingReportAnchorRef = useRef<string | null>(null);
  const openedBotFromReportRef = useRef(false);

  const clearUrlAndShareParams = () => {
    try {
      const nextUrl = new URL(window.location.href);
      let changed = false;
      if (nextUrl.searchParams.has('url')) {
        nextUrl.searchParams.delete('url');
        changed = true;
      }
      if (nextUrl.hash.startsWith('#share=') || nextUrl.hash.startsWith('#url=')) {
        nextUrl.hash = '';
        changed = true;
      }
      if (changed) {
        const cleanHref = `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`;
        window.history.replaceState(window.history.state, '', cleanHref);
      }
    } catch {
      // Ignore history restrictions in sandboxed environments
    }
  };

  const syncBotQueryParam = (slug: string | null, push: boolean) => {
    try {
      const nextUrl = new URL(window.location.href);
      if (slug) {
        nextUrl.searchParams.set('bot', slug);
      } else {
        nextUrl.searchParams.delete('bot');
      }
      const nextHref = `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`;
      const currHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextHref !== currHref) {
        if (push) {
          window.history.pushState({ bot: slug }, '', nextHref);
        } else {
          window.history.replaceState({ bot: slug }, '', nextHref);
        }
      }
    } catch {
      // Ignore history restrictions in sandboxed environments
    }
  };

  const navigateToSection = (nextSection: WorkspaceSection) => {
    setSection(nextSection);
    setSelectedBotSlug(null);
    setMobileNavOpen(false);
    syncBotQueryParam(null, false);
  };

  const navigateToBotGuide = (slugOrUserAgent: string | null, fromReport = false) => {
    setSection('guide');
    setMobileNavOpen(false);
    openedBotFromReportRef.current = fromReport || (openedBotFromReportRef.current && Boolean(slugOrUserAgent));
    if (!slugOrUserAgent) {
      setSelectedBotSlug(null);
      syncBotQueryParam(null, true);
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
      return;
    }
    const merged =
      getBotGuideBySlug(slugOrUserAgent) ?? getBotGuideByUserAgent(slugOrUserAgent);
    const resolvedSlug = merged?.guide.slug ?? null;
    setSelectedBotSlug(resolvedSlug);
    syncBotQueryParam(resolvedSlug, true);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // If storage quota is exceeded, trim to the 10 most recent entries and retry once
      try {
        window.localStorage.setItem(
          HISTORY_STORAGE_KEY,
          JSON.stringify(history.slice(0, 10))
        );
      } catch {
        // Ignore persistent storage errors
      }
    }
  }, [history]);

  // Scroll instantly to top (or restore section anchor when returning to an active report)
  useEffect(() => {
    if (section === 'inspector' && pendingReportAnchorRef.current) {
      const targetId = pendingReportAnchorRef.current;
      pendingReportAnchorRef.current = null;
      window.requestAnimationFrame(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' });
        } else {
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
        }
      });
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [section, selectedBotSlug]);

  // Keep browser Back/Forward in sync with ?bot=<slug> deep links
  useEffect(() => {
    const onPopState = () => {
      const slug = readInitialBotSlugFromLocation();
      if (slug) {
        setSection('guide');
        setSelectedBotSlug(slug);
      } else {
        setSelectedBotSlug(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Update page title, canonical, og:url, and meta description dynamically for each bot guide page
  const activeBotGuide = useMemo(
    () => (section === 'guide' && selectedBotSlug ? getBotGuideBySlug(selectedBotSlug) ?? null : null),
    [section, selectedBotSlug]
  );

  useEffect(() => {
    const siteOrigin = document.documentElement.dataset.siteOrigin || window.location.origin;
    const { url: targetUrl, title: targetTitle, description: targetDesc } =
      pageMetadata(siteOrigin + window.location.pathname, activeBotGuide?.guide);
    document.title = targetTitle;
    document.getElementById('crawllens-app-schema')?.setAttribute('type', activeBotGuide ? 'application/json' : 'application/ld+json');
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]') ?? document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = targetUrl;
    if (!canonical.isConnected) document.head.appendChild(canonical);

    const ensureMeta = (attr: 'name' | 'property', key: string, value: string) => {
      let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = value;
    };

    ensureMeta('name', 'description', targetDesc);
    ensureMeta('property', 'og:url', targetUrl);
    ensureMeta('property', 'og:title', targetTitle);
    ensureMeta('property', 'og:description', targetDesc);
    ensureMeta('name', 'twitter:title', targetTitle);
    ensureMeta('name', 'twitter:description', targetDesc);
  }, [activeBotGuide]);

  // Abort any in-flight live inspection on unmount
  useEffect(() => {
    return () => {
      inspectAbortRef.current?.abort();
    };
  }, []);

  // Close mobile navigation drawer on Escape key
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  // Press "/" anywhere outside inputs to jump straight to the URL bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (section !== 'inspector' || inputMode !== 'url') return;
      e.preventDefault();
      urlInputRef.current?.focus();
      urlInputRef.current?.select();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [section, inputMode]);

  const abortActiveInspection = () => {
    if (inspectAbortRef.current) {
      inspectAbortRef.current.abort();
      inspectAbortRef.current = null;
    }
  };

  const runLiveInspection = async (rawUrl: string) => {
    setErrorMessage(null);
    const check = normalizeAndValidateInputUrl(rawUrl);
    if (!check.ok || !check.normalizedUrl) {
      setErrorMessage(check.error ?? '有効なURLを入力してください。');
      return;
    }

    abortActiveInspection();
    const controller = new AbortController();
    inspectAbortRef.current = controller;

    setUrlInput(check.normalizedUrl);
    setIsLoading(true);

    try {
      const response = await fetch('./api/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: check.normalizedUrl }),
        signal: controller.signal,
      });

      const data = (await response.json()) as {
        report?: InspectionReport;
        error?: string;
      };

      if (controller.signal.aborted) return;

      if (!response.ok || !data.report) {
        setErrorMessage(
          data.error ?? `診断に失敗しました（HTTP ${response.status}）。URLを確認して再度お試しください。`
        );
        return;
      }

      setActiveReport(data.report);
      setIsSharedSnapshot(false);
      clearUrlAndShareParams();
      setMobileSearchExpanded(false);
      setGeneratorSeedReport(data.report);
      setHistory((prev) => {
        const entry = toHistoryEntry(data.report!);
        const deduped = prev.filter((item) => item.id !== entry.id);
        return [entry, ...deduped].slice(0, MAX_HISTORY_ITEMS);
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMessage(
        '診断サーバーとの通信に失敗しました。ネットワーク接続を確認してもう一度お試しください。'
      );
    } finally {
      if (inspectAbortRef.current === controller) {
        inspectAbortRef.current = null;
        setIsLoading(false);
      }
    }
  };

  const runManualInspection = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!manualHtml.trim() && !manualRobotsTxt.trim() && !manualLlmsTxt.trim()) {
      setErrorMessage('HTMLソース・robots.txt・llms.txt のいずれか1つ以上を貼り付けてください。');
      return;
    }

    abortActiveInspection();
    const controller = new AbortController();
    inspectAbortRef.current = controller;
    setIsLoading(true);

    try {
      const response = await fetch('./api/inspect-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUrl: manualTargetUrl.trim(),
          robotsTxt: manualRobotsTxt,
          html: manualHtml,
          llmsTxt: manualLlmsTxt,
        }),
        signal: controller.signal,
      });

      const data = (await response.json()) as {
        report?: InspectionReport;
        error?: string;
      };

      if (controller.signal.aborted) return;

      if (!response.ok || !data.report) {
        setErrorMessage(
          data.error ?? `貼り付け検証に失敗しました（HTTP ${response.status}）。入力内容を確認してください。`
        );
        return;
      }

      setActiveReport(data.report);
      setIsSharedSnapshot(false);
      clearUrlAndShareParams();
      setMobileSearchExpanded(false);
      setGeneratorSeedReport(data.report);
      setHistory((prev) => {
        const entry = toHistoryEntry(data.report!);
        const deduped = prev.filter((item) => item.id !== entry.id);
        return [entry, ...deduped].slice(0, MAX_HISTORY_ITEMS);
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMessage('検証サーバーとの通信に失敗しました。もう一度お試しください。');
    } finally {
      if (inspectAbortRef.current === controller) {
        inspectAbortRef.current = null;
        setIsLoading(false);
      }
    }
  };

  // Existing query links still open. New links keep the target out of document request URLs.
  useEffect(() => {
    const loadFromShareHash = async (hash: string): Promise<boolean> => {
      const token = extractShareTokenFromHash(hash);
      if (!token) return false;
      const decoded = await decodeReportSnapshot(token);
      if (!decoded) {
        setActiveReport(null);
        setIsSharedSnapshot(false);
        setSection('inspector');
        setErrorMessage(
          '共有された診断結果リンクを読み込めませんでした。URLが途中で切れている可能性があります。元のURLを入力して再診断してください。'
        );
        return true;
      }
      const normalized = normalizeStoredReport(decoded);
      setErrorMessage(null);
      setInputMode(normalized.isManual ? 'manual' : 'url');
      setUrlInput(normalized.inputUrl || normalized.finalUrl);
      if (normalized.isManual) {
        setManualTargetUrl(reportUrl(normalized));
      }
      setActiveReport(normalized);
      setIsSharedSnapshot(true);
      setMobileSearchExpanded(false);
      setGeneratorSeedReport(isCurrentReport(normalized) ? normalized : null);
      setSection('inspector');
      return true;
    };

    const openLink = async () => {
      if (await loadFromShareHash(window.location.hash)) return;
      const paramUrl = new URLSearchParams(window.location.hash.slice(1)).get('url')
        ?? new URLSearchParams(window.location.search).get('url');
      if (paramUrl && paramUrl.trim()) {
        const check = normalizeAndValidateInputUrl(paramUrl);
        if (check.ok && check.normalizedUrl) {
          setInputMode('url');
          setSection('inspector');
          void runLiveInspection(check.normalizedUrl);
        } else {
          setErrorMessage(check.error ?? '共有リンクに含まれるURLが無効です。');
        }
      }
    };
    if (!initialQueryHandledRef.current) {
      initialQueryHandledRef.current = true;
      void openLink();
    }

    const onHashChange = () => {
      void openLink();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runLiveInspection(urlInput);
  };

  const handleOpenSample = (key: 'healthy' | 'blocked-spa') => {
    abortActiveInspection();
    setIsLoading(false);
    const sample = SAMPLE_REPORTS[key];
    setErrorMessage(null);
    setInputMode('url');
    setUrlInput(sample.finalUrl);
    setActiveReport(sample);
    setIsSharedSnapshot(false);
    clearUrlAndShareParams();
    setMobileSearchExpanded(false);
    setGeneratorSeedReport(sample);
    setSection('inspector');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetToLanding = () => {
    abortActiveInspection();
    setIsLoading(false);
    setActiveReport(null);
    setIsSharedSnapshot(false);
    clearUrlAndShareParams();
    setMobileSearchExpanded(false);
    setErrorMessage(null);
    setUrlInput('');
    setInputMode('url');
    setSelectedBotSlug(null);
    syncBotQueryParam(null, false);
    setSection('inspector');
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleOpenGeneratorForReport = (
    report: InspectionReport,
    preferredTab?: GeneratorTabId
  ) => {
    setGeneratorSeedReport(isCurrentReport(report) ? report : null);
    setGeneratorInitialTab(preferredTab ?? recommendGeneratorTab(report).tab);
    navigateToSection('generator');
  };

  const handleOpenHistoryReport = (report: InspectionReport) => {
    abortActiveInspection();
    setIsLoading(false);
    setErrorMessage(null);
    setInputMode(report.isManual ? 'manual' : 'url');
    setUrlInput(report.inputUrl || report.finalUrl);
    if (report.isManual) {
      setManualTargetUrl(reportUrl(report));
    }
    setActiveReport(report);
    setIsSharedSnapshot(false);
    clearUrlAndShareParams();
    setMobileSearchExpanded(false);
    setGeneratorSeedReport(isCurrentReport(report) ? report : null);
    setSection('inspector');
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleOpenManualModeForUrl = (url: string) => {
    setInputMode('manual');
    setManualTargetUrl(url);
    setMobileSearchExpanded(true);
    setErrorMessage(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Find the most recent previous scan of the same URL in history for before/after diffing (supports both live & manual)
  const previousReportForActive = useMemo(() => {
    if (!activeReport || activeReport.isDemo || !reportUrl(activeReport)) return null;
    const match = history.find(
      (entry) => entry.finalUrl === activeReport.finalUrl && entry.id !== activeReport.id &&
        entry.report.analysisVersion === activeReport.analysisVersion && Boolean(entry.isManual) === Boolean(activeReport.isManual)
    );
    return match?.report ?? null;
  }, [activeReport, history]);

  const navItems: {
    id: WorkspaceSection;
    label: string;
    icon: typeof Search;
    count?: number;
  }[] = [
    { id: 'inspector', label: 'URL診断', icon: Search },
    { id: 'generator', label: '修正コード生成', icon: Code2 },
    { id: 'history', label: '診断履歴', icon: History, count: history.length },
    { id: 'guide', label: 'AIボット解説', icon: BookOpen },
  ];

  const isCompactSearchBar = Boolean(activeReport && !isLoading);

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      {/* Brand Wordmark */}
      <div className="flex h-14 items-center justify-between border-b border-slate-200/80 px-5">
        <button
          type="button"
          onClick={handleResetToLanding}
          className="inline-flex items-center gap-2.5 text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:opacity-85"
        >
          <BrandMark />
          <span>CrawlLens</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="ナビゲーションを閉じる"
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Primary Workspace Navigation */}
      <nav aria-label="メインワークスペース" className="px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                navigateToSection(item.id);
              }}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-[14px] font-medium whitespace-nowrap ${
                active
                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-[#1D4ED8]' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                {item.label}
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active ? 'text-[#1D4ED8]' : 'text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Recent Scans Quick Jump */}
      <div className="mt-1 flex-1 overflow-y-auto border-t border-slate-200/80 px-3 py-4">
        <div className="px-3 text-[11px] font-semibold tracking-wide text-slate-400">
          最近の診断URL
        </div>
        {history.length === 0 ? (
          <p className="mt-2.5 px-3 text-xs leading-relaxed text-slate-400">
            実測したURLはここに自動記録され、ワンクリックでいつでも見返せます。
          </p>
        ) : (
          <ul className="mt-2 space-y-0.5">
            {history.slice(0, 8).map((entry) => {
              const isCurrent =
                section === 'inspector' && activeReport?.id === entry.id;
              const unavailable = Boolean(entry.htmlUnavailable || entry.wafBlocked);
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => handleOpenHistoryReport(entry.report)}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left text-xs ${
                      isCurrent
                        ? 'bg-slate-900 font-medium text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="truncate font-mono">
                      {entry.finalUrl.replace(/^https?:\/\//, '')}
                    </span>
                    <span
                      className={`font-mono text-[11px] tabular-nums shrink-0 ${
                        isCurrent ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {unavailable ? '制限' : `${entry.seoPass}/${entry.seoTotal}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Quiet Honest Footer */}
      <div className="border-t border-slate-200/80 px-5 py-3.5 text-[11px] leading-relaxed text-slate-500">
        登録不要 · 診断データの保存先はこのブラウザー
      </div>
    </div>
  );

  return (
    <div className="print-shell-reset flex min-h-screen bg-[#F6F8FB] text-[#0F172A]">
      {/* Desktop Fixed Sidebar */}
      <aside className="print-hidden hidden w-60 shrink-0 border-r border-slate-200/80 bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:block">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileNavOpen && (
        <div
          className="print-hidden fixed inset-0 z-40 flex bg-slate-900/35 backdrop-blur-[1px] lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <aside className="h-full w-64 border-r border-slate-200 bg-white shadow-xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="print-main-reset flex min-w-0 flex-1 flex-col lg:pl-60">
        {/* Top Bar Contract: Contextual Breadcrumb on Left, Single Primary Action on Right */}
        <header className="print-hidden sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="メニューを開く"
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <nav
              aria-label="パンくずリスト"
              className="flex min-w-0 items-center gap-2 text-sm"
            >
              <button
                type="button"
                onClick={handleResetToLanding}
                className="hidden text-slate-500 hover:text-slate-900 whitespace-nowrap sm:inline"
              >
                CrawlLens
              </button>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              {activeBotGuide ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigateToBotGuide(null)}
                    className="hidden truncate text-slate-500 hover:text-slate-900 whitespace-nowrap sm:inline"
                  >
                    {SECTION_LABELS[section]}
                  </button>
                  <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                    /
                  </span>
                  <span className="truncate font-mono font-semibold text-slate-900">
                    {activeBotGuide.definition.userAgent}
                  </span>
                </>
              ) : (
                <span className="truncate font-semibold text-slate-900">
                  {SECTION_LABELS[section]}
                </span>
              )}
              {section === 'inspector' && activeReport && (
                <>
                  <span className="hidden text-slate-300 md:inline" aria-hidden="true">
                    /
                  </span>
                  <span className="hidden truncate font-mono text-xs text-slate-500 md:inline max-w-[260px]">
                    {activeReport.origin.replace(/^https?:\/\//, '')}
                  </span>
                </>
              )}
            </nav>
          </div>

          {section === 'inspector' && activeReport ? (
            <button
              type="button"
              onClick={handleResetToLanding}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              トップへ戻る
            </button>
          ) : section !== 'inspector' ? (
            <button
              type="button"
              onClick={() => navigateToSection('inspector')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              URL診断へ戻る
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigateToSection('guide')}
              className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <BookOpen className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              AIボット解説
            </button>
          )}
        </header>

        {/* Active Workspace Viewport */}
        <main className="print-main-reset mx-auto w-full max-w-[1160px] flex-1 px-4 py-7 sm:px-7 lg:px-9 lg:py-9">
          {section === 'inspector' && (
            <div className="space-y-7">
              {/* Adaptive URL Inspection Bar: Spacious Hero on Landing, Crisp Compact Bar when Viewing a Report */}
              <section
                className={`print-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${
                  isCompactSearchBar ? 'p-4 sm:px-6 sm:py-4.5' : 'p-6 sm:p-9'
                }`}
              >
                {!isCompactSearchBar && (
                  <div className="max-w-3xl">
                    <p className="text-[13px] font-semibold tracking-wide text-[#1D4ED8]">
                      無料・登録不要
                    </p>
                    <h1 className="editorial-title mt-2.5 text-slate-900">
                      <span className="inline-block">検索ボットの</span><wbr />
                      <span className="inline-block">巡回とSEOを診断</span>
                    </h1>
                    <p className="mt-3 max-w-[42em] text-[15px] leading-[1.85] text-slate-700">
                      URLを入力すると、Google・BingやAI検索ボットの巡回設定と、JavaScriptを使わずに読める本文を確認できます。
                    </p>
                  </div>
                )}

                {/* Mobile Collapsed Bar when Viewing a Report (so Verdict Appears Above the Fold) */}
                {isCompactSearchBar && !mobileSearchExpanded && (
                  <div className="flex items-center justify-between gap-3 sm:hidden">
                    <div className="min-w-0 flex items-center gap-2 text-xs text-slate-600">
                      <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <span className="truncate font-mono">{activeReport?.finalUrl}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileSearchExpanded(true)}
                      className="inline-flex min-h-[38px] shrink-0 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                    >
                      URLを変更
                    </button>
                  </div>
                )}

                <div className={isCompactSearchBar && !mobileSearchExpanded ? 'hidden sm:block' : ''}>
                {/* Mode Switcher: Live URL Scan vs Offline Code Paste */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 ${
                    isCompactSearchBar ? 'mb-3' : 'mt-5 mb-3'
                  }`}
                >
                  <div
                    role="tablist"
                    aria-label="検証方法の切替"
                    className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inputMode === 'url'}
                      onClick={() => {
                        setInputMode('url');
                        setErrorMessage(null);
                      }}
                      className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                        inputMode === 'url'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      URLから実測
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inputMode === 'manual'}
                      onClick={() => {
                        setInputMode('manual');
                        setErrorMessage(null);
                      }}
                      className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                        inputMode === 'manual'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      公開前HTML貼り付け
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    {inputMode === 'manual' && (
                      <button
                        type="button"
                        onClick={() => {
                          setManualTargetUrl('https://staging.example.jp/guide');
                          setManualRobotsTxt(SAMPLE_MANUAL_ROBOTS);
                          setManualHtml(SAMPLE_MANUAL_HTML);
                          setManualLlmsTxt(SAMPLE_MANUAL_LLMS);
                          setShowManualLlms(true);
                          setErrorMessage(null);
                        }}
                        className="min-h-[36px] px-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                      >
                        サンプルコードを挿入
                      </button>
                    )}
                    {isCompactSearchBar && (
                      <button
                        type="button"
                        onClick={() => setMobileSearchExpanded(false)}
                        className="inline-flex min-h-[36px] items-center text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap sm:hidden"
                      >
                        閉じる
                      </button>
                    )}
                  </div>
                </div>

                {inputMode === 'url' ? (
                  <form onSubmit={handleSubmit} noValidate>
                    <label htmlFor="inspect-url-input" className="sr-only">
                      診断するWebサイトのURL
                    </label>
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                      <div className="relative flex flex-1 items-center rounded-lg border border-slate-300 bg-white focus-within:border-[#1D4ED8] focus-within:ring-4 focus-within:ring-[#1D4ED8]/10">
                        <Search
                          className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          ref={urlInputRef}
                          id="inspect-url-input"
                          type="text"
                          inputMode="url"
                          autoComplete="url"
                          value={urlInput}
                          onChange={(e) => {
                            setUrlInput(e.target.value);
                            if (errorMessage) setErrorMessage(null);
                          }}
                          placeholder="https://example.com"
                          className="w-full bg-transparent py-2.5 pl-2.5 pr-9 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                        />
                        {urlInput.length > 0 && !isLoading ? (
                          <button
                            type="button"
                            onClick={() => {
                              setUrlInput('');
                              setErrorMessage(null);
                              urlInputRef.current?.focus();
                            }}
                            aria-label="入力したURLをクリア"
                            className="absolute right-2 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ) : (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute right-3 hidden font-mono text-[11px] text-slate-400 sm:inline"
                          >
                            /
                          </span>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={isLoading}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            診断中...
                          </>
                        ) : isCompactSearchBar ? (
                          '診断する'
                        ) : (
                          <>
                            無料で技術診断する
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={runManualInspection} className="manual-inputs space-y-3" noValidate>
                    <p id="manual-processing-note" className="input-note">
                      入力したHTML・robots.txt・llms.txtは、CrawlLensのサーバーに送信して解析します。診断時に対象サイトへはアクセスしません。
                    </p>
                    <div>
                      <label
                        htmlFor="manual-target-url"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        想定URL（任意。空欄の場合は / の巡回設定を確認）
                      </label>
                      <input
                        id="manual-target-url"
                        type="text"
                        value={manualTargetUrl}
                        onChange={(e) => setManualTargetUrl(e.target.value)}
                        placeholder="https://staging.example.jp/guide"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <label
                          htmlFor="manual-robots-input"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          robots.txt 内容（任意）
                        </label>
                        <textarea
                          id="manual-robots-input"
                          rows={5}
                          value={manualRobotsTxt}
                          onChange={(e) => {
                            setManualRobotsTxt(e.target.value);
                            if (errorMessage) setErrorMessage(null);
                          }}
                          placeholder={'User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /'}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="manual-html-input"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          HTMLソース（任意）
                        </label>
                        <textarea
                          id="manual-html-input"
                          rows={5}
                          value={manualHtml}
                          onChange={(e) => {
                            setManualHtml(e.target.value);
                            if (errorMessage) setErrorMessage(null);
                          }}
                          placeholder={'<!doctype html>\n<html lang="ja">\n<head><title>...</title></head>\n<body><h1>...</h1></body>\n</html>'}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setShowManualLlms((v) => !v)}
                        aria-expanded={showManualLlms}
                        className="text-xs font-medium text-slate-600 hover:text-[#1D4ED8]"
                      >
                        {showManualLlms
                          ? '− llms.txt の貼り付け欄を閉じる'
                          : '＋ llms.txt も一緒に検証する（任意）'}
                      </button>
                      {showManualLlms && (
                        <div className="mt-2">
                          <label
                            htmlFor="manual-llms-input"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            llms.txt 内容（任意・Markdown形式）
                          </label>
                          <textarea
                            id="manual-llms-input"
                            rows={4}
                            value={manualLlmsTxt}
                            onChange={(e) => {
                              setManualLlmsTxt(e.target.value);
                              if (errorMessage) setErrorMessage(null);
                            }}
                            placeholder={'# サイト名\n\n> サイトの簡潔な説明\n\n- [主要ページ](https://example.com/guide): 説明'}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500">
                        入力したコードはサーバーに保存しません。診断結果はこのブラウザーの履歴に残ります。
                      </span>
                      <button
                        type="submit"
                        disabled={isLoading}
                        className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 whitespace-nowrap"
                        aria-describedby="manual-processing-note"
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            検証中...
                          </>
                        ) : (
                          <>
                            貼り付けたコードを検証する
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {/* Quick Live Tests & Sample Report Shortcuts (Landing only — hidden when viewing a report for clean client presentation) */}
                {!isCompactSearchBar && (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-400">実測を試す:</span>
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => void runLiveInspection('https://example.com')}
                          className="inline-flex min-h-[36px] items-center px-1 font-mono font-medium text-[#1D4ED8] hover:underline disabled:opacity-50 whitespace-nowrap"
                        >
                          example.com
                        </button>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => void runLiveInspection('https://www.wikipedia.org')}
                          className="inline-flex min-h-[36px] items-center px-1 font-mono font-medium text-[#1D4ED8] hover:underline disabled:opacity-50 whitespace-nowrap"
                        >
                          wikipedia.org
                        </button>
                      </div>

                      <span aria-hidden="true" className="hidden text-slate-200 sm:inline">|</span>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-400">サンプル結果:</span>
                        <button
                          type="button"
                          onClick={() => handleOpenSample('healthy')}
                          className="inline-flex min-h-[36px] items-center px-1 font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-slate-900 whitespace-nowrap"
                        >
                          理想的な設定例
                        </button>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={() => handleOpenSample('blocked-spa')}
                          className="inline-flex min-h-[36px] items-center px-1 font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-slate-900 whitespace-nowrap"
                        >
                          課題がある設定例
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                )}
              </section>

              {/* Loading Skeleton (Geometry-matched to Report Card) */}
              {isLoading && (
                <section
                  aria-live="polite"
                  className="rounded-xl border border-slate-200/90 bg-white p-6 space-y-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
                    <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" aria-hidden="true" />
                    HTML・robots.txt・llms.txt・sitemap.xml を順に検証しています...
                  </div>
                  <div className="h-12 w-full rounded-lg bg-slate-100/80" />
                  <div className="grid grid-cols-2 gap-4 pt-2 lg:grid-cols-4">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="space-y-2.5">
                        <div className="h-3 w-24 rounded bg-slate-100" />
                        <div className="h-7 w-20 rounded bg-slate-200/70" />
                        <div className="h-1 w-full rounded bg-slate-100" />
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Empty Initial State: Structured 3-Pillar Overview + Honest Policy Strip */}
              {!isLoading && !activeReport && (
                <div className="space-y-7">
                  <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                    <div className="grid grid-cols-1 divide-y divide-slate-200/80 md:grid-cols-3 md:divide-x md:divide-y-0">
                      <div className="p-7">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-semibold text-slate-400">
                            01
                          </span>
                          <ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        </div>
                        <h2 className="mt-3.5 text-[16px] font-bold leading-snug text-slate-900">
                          「AI検索」と「AI学習」を分けて確認
                        </h2>
                        <p className="mt-2.5 text-[13.5px] leading-[1.8] text-slate-600">
                          ChatGPT検索などの「引用・検索用」と、モデル学習に使う「学習用」など計13種のボットを4役割に分け、今の許可・拒否設定をひと目で確認できます。
                        </p>
                      </div>

                      <div className="p-7">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-semibold text-slate-400">
                            02
                          </span>
                          <Terminal className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        </div>
                        <h2 className="mt-3.5 text-[16px] font-bold leading-snug text-slate-900">
                          AIボットから本文が読めるか実測
                        </h2>
                        <p className="mt-2.5 text-[13.5px] leading-[1.8] text-slate-600">
                          JavaScriptを動かさずに読み取るAI検索ボットから見て、本文が白紙になっていないか。実際に抽出された文章と文字数をそのまま確認できます。
                        </p>
                      </div>

                      <div className="p-7">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-semibold text-slate-400">
                            03
                          </span>
                          <FileCode2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        </div>
                        <h2 className="mt-3.5 text-[16px] font-bold leading-snug text-slate-900">
                          そのまま貼れる修正コードを即作成
                        </h2>
                        <p className="mt-2.5 text-[13.5px] leading-[1.8] text-slate-600">
                          診断で見つかった不足点に合わせて、robots.txt・llms.txt・構造化データの設定コードや、制作会社へ渡せる依頼メモをワンクリックで作成できます。
                        </p>
                      </div>
                    </div>
                  </section>

                  <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-slate-500">
                    <span>
                      ※ 公開HTML・robots.txt・llms.txt の設定事実のみを解析します（検索順位・AI引用の保証や営業登録はありません）。
                    </span>
                    <button
                      type="button"
                      onClick={() => navigateToSection('guide')}
                      className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#1D4ED8] whitespace-nowrap"
                    >
                      監視ボット13種の解説を見る
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {/* Active Inspection Report (key resets local filters/disclosures cleanly per scan) */}
              {!isLoading && activeReport && (
                <InspectionReportView
                  key={activeReport.id}
                  report={activeReport}
                  previousReport={previousReportForActive}
                  isSharedSnapshot={isSharedSnapshot}
                  onOpenGeneratorForReport={handleOpenGeneratorForReport}
                  onReinspectUrl={(url) => {
                    setInputMode('url');
                    void runLiveInspection(url);
                  }}
                  onOpenManualModeForUrl={handleOpenManualModeForUrl}
                  onOpenBotGuide={(userAgent) => navigateToBotGuide(userAgent, true)}
                />
              )}
            </div>
          )}

          {section === 'generator' && (
            <FixCodeGenerator
              seedReport={generatorSeedReport}
              initialTab={generatorInitialTab}
            />
          )}

          {section === 'history' && (
            <HistoryView
              entries={history}
              onOpenReport={handleOpenHistoryReport}
              onDeleteEntry={(id) => {
                setHistory((prev) => prev.filter((item) => item.id !== id));
                if (activeReport?.id === id) setActiveReport(null);
                if (generatorSeedReport?.id === id) setGeneratorSeedReport(null);
              }}
              onClearAll={() => {
                setHistory([]);
                if (activeReport && !activeReport.isDemo) {
                  setActiveReport(null);
                  setUrlInput('');
                }
                if (generatorSeedReport && !generatorSeedReport.isDemo) {
                  setGeneratorSeedReport(null);
                }
              }}
              onJumpToInspector={handleResetToLanding}
            />
          )}

          {section === 'guide' && (
            <BotGuideView
              selectedBotSlug={selectedBotSlug}
              hasActiveReport={Boolean(activeReport)}
              onSelectBotSlug={(slug) => navigateToBotGuide(slug, false)}
              onOpenRobotsGenerator={() => {
                setGeneratorInitialTab('robots');
                navigateToSection('generator');
              }}
              onBackToReport={() => {
                if (openedBotFromReportRef.current) {
                  pendingReportAnchorRef.current = 'section-robots';
                  openedBotFromReportRef.current = false;
                }
                navigateToSection('inspector');
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
