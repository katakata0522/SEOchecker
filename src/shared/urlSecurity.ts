/**
 * URL normalization and SSRF defense helpers.
 * Blocks loopback, private RFC1918, CGNAT, link-local / cloud metadata,
 * multicast, reserved IPv4/IPv6 ranges, and non-HTTP(S) schemes.
 */

const ALLOWED_PORTS = new Set(['', '80', '443']);

export interface UrlValidationResult {
  ok: boolean;
  normalizedUrl?: string;
  error?: string;
}

export function normalizeAndValidateInputUrl(rawInput: string): UrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: '診断したいWebサイトのURLを入力してください。' };
  }
  if (trimmed.length > 2048) {
    return { ok: false, error: 'URLが長すぎます（2,048文字以内で入力してください）。' };
  }
  if (/\s/.test(trimmed)) {
    return { ok: false, error: 'URLに空白文字が含まれています。正しいURLを入力してください。' };
  }

  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { ok: false, error: 'URLの形式が正しくありません（例: https://example.com）。' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'http:// または https:// の公開URLのみ診断できます。' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: '認証情報を含むURLは診断できません。' };
  }

  if (!ALLOWED_PORTS.has(parsed.port)) {
    return { ok: false, error: '標準ポート（80 / 443）以外のURLは診断できません。' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || isBlockedHostname(host)) {
    return {
      ok: false,
      error: 'ローカル環境やプライベートネットワーク向けのURLは安全のため診断できません。',
    };
  }

  // Require at least one dot for public hostnames (unless IPv4 literal, which is checked below)
  if (!host.includes('.') && !host.includes(':')) {
    return { ok: false, error: '公開ドメインのURLを入力してください（例: https://example.com）。' };
  }

  if (isBlockedIpAddress(host)) {
    return {
      ok: false,
      error: 'プライベートIP・ローカルIPアドレスは安全のため診断できません。',
    };
  }

  // Strip URL hash fragment for server requests
  parsed.hash = '';

  return { ok: true, normalizedUrl: parsed.toString() };
}

export function isBlockedHostname(hostname: string): boolean {
  const clean = hostname.toLowerCase().replace(/\.$/, '');
  if (
    clean === 'localhost' ||
    clean.endsWith('.localhost') ||
    clean.endsWith('.local') ||
    clean.endsWith('.internal') ||
    clean === 'metadata.google.internal' ||
    clean === 'metadata'
  ) {
    return true;
  }
  return false;
}

export function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

export function isBlockedIpv4(ip: string): boolean {
  const octets = parseIpv4Octets(ip);
  if (!octets) return false;
  const [a, b, c] = octets;

  // 0.0.0.0/8 (This network)
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC1918 Private)
  if (a === 10) return true;
  // 100.64.0.0/10 (Carrier-grade NAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (Loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (Link-local & Cloud Metadata 169.254.169.254)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC1918 Private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 (IETF Protocol Assignments)
  if (a === 192 && b === 0 && c === 0) return true;
  // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 0 && c === 2) return true;
  // 192.168.0.0/16 (RFC1918 Private)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (Benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 198.51.100.0/24 & 203.0.113.0/24 (Documentation)
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  // 224.0.0.0/4 (Multicast) and 240.0.0.0/4 (Reserved/Broadcast)
  if (a >= 224) return true;

  return false;
}

export function isBlockedIpv6(rawIp: string): boolean {
  const clean = rawIp.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!clean.includes(':')) return false;

  // Unspecified :: or Loopback ::1 (compact or expanded)
  if (
    clean === '::' ||
    clean === '::1' ||
    /^(0+:)+0*1$/.test(clean) ||
    /^(0+:)*0+$/.test(clean)
  ) {
    return true;
  }

  // IPv4-mapped / IPv4-translated / NAT64 dotted-decimal suffix (e.g. ::ffff:127.0.0.1, 0:0:0:0:0:ffff:127.0.0.1, 64:ff9b::127.0.0.1)
  const embeddedV4 = clean.match(/(?:^|:)(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (embeddedV4) {
    return isBlockedIpv4(embeddedV4[1]);
  }

  // IPv4-mapped hex forms (::ffff:7f00:1 or 0:0:0:0:0:ffff:7f00:1)
  const v4MappedHex = clean.match(/^(?:(?:0+:){0,5}:?|::)ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (v4MappedHex) {
    const hi = parseInt(v4MappedHex[1], 16);
    const lo = parseInt(v4MappedHex[2], 16);
    const reconstructed = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
    return isBlockedIpv4(reconstructed);
  }

  // NAT64 well-known prefix 64:ff9b::/96 (hex suffix)
  const nat64Hex = clean.match(/^0*64:0*ff9b:(?:0*:)*:?([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (nat64Hex) {
    const hi = parseInt(nat64Hex[1], 16);
    const lo = parseInt(nat64Hex[2], 16);
    const reconstructed = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
    return isBlockedIpv4(reconstructed);
  }

  const segments = clean.split(':');
  const firstSegment = segments[0] || '0';
  const secondSegment = segments[1] || '0';
  const firstVal = parseInt(firstSegment, 16);
  const secondVal = parseInt(secondSegment, 16);
  if (Number.isNaN(firstVal)) return true;

  // Discard prefix 100::/64
  if (firstVal === 0x0100 && clean.startsWith('100::')) return true;
  // Documentation 2001:db8::/32
  if (firstVal === 0x2001 && secondVal === 0x0db8) return true;
  // Unique Local fc00::/7 (fc00..fdff)
  if (firstVal >= 0xfc00 && firstVal <= 0xfdff) return true;
  // Link-Local fe80::/10 (fe80..febf)
  if (firstVal >= 0xfe80 && firstVal <= 0xfebf) return true;
  // Site-Local deprecated fec0::/10
  if (firstVal >= 0xfec0 && firstVal <= 0xfeff) return true;
  // Multicast ff00::/8
  if (firstVal >= 0xff00) return true;

  return false;
}

export function isBlockedIpAddress(ipOrHost: string): boolean {
  const clean = ipOrHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (parseIpv4Octets(clean)) {
    return isBlockedIpv4(clean);
  }
  if (clean.includes(':')) {
    return isBlockedIpv6(clean);
  }
  return false;
}

export function safeExternalHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
