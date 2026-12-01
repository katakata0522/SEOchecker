import { reportTargetLabel, reportUrl } from './reportVersion.ts';
import { buildPlainSummary } from './generators';
import { llmsLabel, sitemapLabel } from './assetStatus.ts';
import { formatBotCount } from './robotsParser.ts';
import type { InspectionReport } from './types';

const SHARE_HASH_PREFIX = '#share=';
const MAX_SHARE_TOKEN_LENGTH = 32_000;

/**
 * Generates a clean, filesystem-safe document title used by browsers
 * as the default filename when saving via window.print() -> Save as PDF.
 */
export function buildPdfDocumentTitle(report: InspectionReport): string {
  let host = 'report';
  try {
    host = new URL(reportUrl(report)).hostname.replace(/[^a-z0-9.-]/gi, '_');
  } catch {
    host = report.isManual && !report.inputUrl ? 'manual' : report.origin.replace(/^https?:\/\//i, '').replace(/[^a-z0-9.-]/gi, '_') || 'report';
  }
  const dt = new Date(report.inspectedAt);
  const datePart = Number.isNaN(dt.getTime())
    ? 'snapshot'
    : `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate()
      ).padStart(2, '0')}`;
  return `CrawlLens診断レポート_${host}_${datePart}`;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64url.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressDeflateRaw(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const readPromise = new Response(cs.readable).arrayBuffer();
    const writer = cs.writable.getWriter();
    void writer
      .write(new Uint8Array(input))
      .then(() => writer.close())
      .catch(() => undefined);
    const out = await readPromise;
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const readPromise = new Response(ds.readable).arrayBuffer();
    const writer = ds.writable.getWriter();
    void writer
      .write(new Uint8Array(input))
      .then(() => writer.close())
      .catch(() => undefined);
    const out = await readPromise;
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

/**
 * Creates a compact, privacy-preserving copy of an InspectionReport suitable for URL hash sharing.
 * Long raw snippets are trimmed so the share link stays short and reliable across browsers/chat apps.
 */
function compactReportForShare(report: InspectionReport): InspectionReport {
  const embeddedImage = /^data:/i.test(report.meta.ogImage?.trim() ?? '');
  return {
    ...report,
    sharedImageOmitted: embeddedImage || report.sharedImageOmitted,
    meta: {
      ...report.meta,
      ogImage: embeddedImage ? null : report.meta.ogImage,
      headings: report.meta.headings.slice(0, 20).map((h) => ({
        level: h.level,
        text: h.text.slice(0, 120),
      })),
    },
    robots: {
      ...report.robots,
      sourceText: undefined,
      rawSnippet: report.robots.rawSnippet.slice(0, 800),
      sitemaps: report.robots.sitemaps.slice(0, 5),
    },
    llmsTxt: {
      ...report.llmsTxt,
      rawSnippet: report.llmsTxt.rawSnippet.slice(0, 600),
    },
    rawText: {
      ...report.rawText,
      excerpt: report.rawText.excerpt.slice(0, 420),
    },
    jsonLd: {
      ...report.jsonLd,
      items: report.jsonLd.items.slice(0, 10),
    },
    redirectChain: report.redirectChain?.slice(0, 8),
  };
}

/**
 * Encodes an InspectionReport into a URL-safe token (`z.<deflate-base64url>` or `j.<json-base64url>`).
 */
export async function encodeReportSnapshot(
  report: InspectionReport
): Promise<{ token: string; compressed: boolean }> {
  const payload = JSON.stringify({ v: 1, r: compactReportForShare(report) });
  const rawBytes = new TextEncoder().encode(payload);
  const compressedBytes = await compressDeflateRaw(rawBytes);

  const compressed = compressedBytes !== null && compressedBytes.length < rawBytes.length;
  const token = compressed ? 'z.' + bytesToBase64Url(compressedBytes) : 'j.' + bytesToBase64Url(rawBytes);
  if (token.length > MAX_SHARE_TOKEN_LENGTH) {
    throw new RangeError('診断データが共有リンクの上限を超えました。PDFまたはMarkdownで共有してください。');
  }
  return { token, compressed };
}

/**
 * Safely validates and decodes a shared report token back into an InspectionReport.
 * Returns null if the token is missing, corrupted, oversized, or fails structural validation.
 */
export async function decodeReportSnapshot(rawHashOrToken: string): Promise<InspectionReport | null> {
  if (!rawHashOrToken || typeof rawHashOrToken !== 'string') return null;

  let token = rawHashOrToken.trim();
  if (token.startsWith(SHARE_HASH_PREFIX)) {
    token = token.slice(SHARE_HASH_PREFIX.length);
  }
  if (!token || token.length > MAX_SHARE_TOKEN_LENGTH) return null;

  try {
    let jsonText = '';
    if (token.startsWith('z.')) {
      const compressedBytes = base64UrlToBytes(token.slice(2));
      const rawBytes = await decompressDeflateRaw(compressedBytes);
      if (!rawBytes) return null;
      jsonText = new TextDecoder().decode(rawBytes);
    } else if (token.startsWith('j.')) {
      const rawBytes = base64UrlToBytes(token.slice(2));
      jsonText = new TextDecoder().decode(rawBytes);
    } else {
      return null;
    }

    const parsed = JSON.parse(jsonText) as { v?: number; r?: unknown };
    if (!parsed || parsed.v !== 1 || !parsed.r || typeof parsed.r !== 'object') {
      return null;
    }

    const candidate = parsed.r as Partial<InspectionReport>;
    if (
      typeof candidate.finalUrl !== 'string' ||
      typeof candidate.origin !== 'string' ||
      typeof candidate.inspectedAt !== 'string' ||
      !Array.isArray(candidate.seoChecks) ||
      !candidate.robots ||
      !Array.isArray(candidate.robots.bots) ||
      !candidate.meta ||
      !candidate.rawText ||
      !candidate.jsonLd ||
      !candidate.llmsTxt ||
      !candidate.sitemap
    ) {
      return null;
    }

    // Strict protocol validation on finalUrl
    const parsedUrl = new URL(candidate.finalUrl);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return null;
    }

    return candidate as InspectionReport;
  } catch {
    return null;
  }
}

export function extractShareTokenFromHash(hash: string): string | null {
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) return null;
  const token = hash.slice(SHARE_HASH_PREFIX.length).trim();
  return token.length > 0 ? token : null;
}

export function buildLiveReinspectShareUrl(baseOriginAndPath: string, targetUrl: string): string {
  const cleanBase = baseOriginAndPath.split('?')[0].split('#')[0];
  return `${cleanBase}#url=${encodeURIComponent(targetUrl)}`;
}

export async function buildSnapshotShareUrl(
  baseOriginAndPath: string,
  report: InspectionReport
): Promise<{ url: string; compressed: boolean }> {
  const cleanBase = baseOriginAndPath.split('?')[0].split('#')[0];
  const { token, compressed } = await encodeReportSnapshot(report);
  return {
    url: `${cleanBase}${SHARE_HASH_PREFIX}${token}`,
    compressed,
  };
}

export function buildShareSummaryText(report: InspectionReport, shareUrl?: string): string {
  const summary = buildPlainSummary(report);
  const htmlUnavailable = Boolean(report.htmlUnavailable || report.wafBlocked);
  const mainChars = report.rawText.mainContentCharCount ?? report.rawText.visibleCharCount;

  const lines = [
    `【CrawlLens 技術診断結果】${report.meta.title || reportTargetLabel(report)}`,
    `URL: ${reportTargetLabel(report)}`,
    `結論: ${summary.headline}`,
    `・基本チェック（計測対象）: ${
      htmlUnavailable
        ? '未計測（HTML取得制限）'
        : `${report.seoSummary.criticalPass}/${report.seoSummary.criticalTotal}`
    }`,
    `・従来検索ボットの設定上の許可: ${formatBotCount(report.robots.summary.searchAllowed, report.robots.summary.searchTotal, '種')}`,
    `・AI検索ボットの設定上の許可: ${formatBotCount(report.robots.summary.aiSearchAllowed, report.robots.summary.aiSearchTotal, '種')}`,
    `・llms.txt：${llmsLabel(report.llmsTxt, report.isManual)}`,
    `・サイトマップ：${sitemapLabel(report.sitemap, report.isManual)}`,
    `・初期HTMLメイン本文: ${htmlUnavailable ? '未計測' : `${mainChars.toLocaleString('ja-JP')}文字`}`,
  ];
  if (shareUrl) {
    lines.push('', `レポートを見る: ${shareUrl}`);
  }
  return lines.join('\n');
}

export function buildSocialShareLinks(
  report: InspectionReport,
  shareUrl: string,
  emailShareUrl = shareUrl
): {
  xUrl: string;
  lineUrl: string;
  mailtoUrl: string;
} {
  const summary = buildPlainSummary(report);
  const shortTitle = (report.meta.title || reportTargetLabel(report)).slice(0, 60);
  const postText = `CrawlLensで「${shortTitle}」のSEO・AI検索クローラー設定を診断しました（${summary.headline}）`;
  const emailSubject = `【SEO・AIクローラー診断結果】${shortTitle}`;
  const emailBody = buildShareSummaryText(report, emailShareUrl);

  return {
    xUrl: `https://x.com/intent/tweet?text=${encodeURIComponent(postText)}&url=${encodeURIComponent(shareUrl)}`,
    lineUrl: `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(postText)}`,
    mailtoUrl: `mailto:?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`,
  };
}
