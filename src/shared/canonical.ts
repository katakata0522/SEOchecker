import type { CheerioAPI } from 'cheerio';
import type { CheckSeverity } from './types.ts';

function splitLinkField(value: string, separator: string): string[] {
  const parts: string[] = [];
  let start = 0, quote = false, angle = false;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (quote && ch === '\\') { i++; continue; }
    if (ch === '"' && !angle) quote = !quote;
    else if (!quote && ch === '<') angle = true;
    else if (!quote && ch === '>') angle = false;
    else if (ch === separator && !quote && !angle) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts;
}

function absoluteTarget(value: string, base?: string): string | null {
  if (!value.trim()) return null;
  try {
    const u = new URL(value, base || undefined);
    if (!['http:', 'https:'].includes(u.protocol)) return null;
    u.hash = '';
    return u.href;
  } catch { return null; }
}

export function readCanonical($: CheerioAPI, finalUrl: string, headers: string[]) {
  const entries: { raw: string; target: string | null; via: string }[] = [];
  const base = $('head > base[href]').first().attr('href');
  const baseUrl = base ? absoluteTarget(base, finalUrl) ?? finalUrl : finalUrl;
  let ignored = 0;
  $('link[rel]').each((_, el) => {
    if (!($(el).attr('rel') ?? '').toLowerCase().split(/\s+/).includes('canonical')) return;
    if (!$(el).parent().is('head')) { ignored++; return; }
    const raw = $(el).attr('href')?.trim() ?? '';
    entries.push({ raw, target: absoluteTarget(raw, baseUrl), via: 'HTML head' });
  });
  for (const field of headers) {
    for (const link of splitLinkField(field, ',')) {
      const [url, ...params] = splitLinkField(link, ';');
      const target = /^<([^>]*)>$/.exec(url);
      if (!target) continue;
      const attrs = new Map<string, string>();
      for (const part of params) {
        const match = /^([^=\s]+)\s*=\s*(.*)$/.exec(part);
        if (match) attrs.set(match[1].toLowerCase(), match[2].replace(/^"(.*)"$/, '$1').replace(/\\(.)/g, '$1'));
      }
      if (!attrs.get('rel')?.toLowerCase().split(/\s+/).includes('canonical')) continue;
      if (attrs.has('anchor') && absoluteTarget(attrs.get('anchor')!, finalUrl) !== absoluteTarget(finalUrl)) continue;
      entries.push({ raw: target[1], target: absoluteTarget(target[1], finalUrl), via: 'HTTP Link' });
    }
  }
  const targets = new Set(entries.map(e => e.target));
  const resolvedCanonical = targets.size === 1 ? entries[0].target : null;
  const canonical = resolvedCanonical ? entries[0].raw : null;
  let status: CheckSeverity = 'warn';
  let observed = entries.map(e => e.via + '：' + (e.raw || '空欄')).join(' / ') || '未設定';
  let guidance = 'ページの代表URLを伝えるには、head内またはHTTPのLinkヘッダーで宣言できます。';
  if (targets.size > 1) {
    status = 'fail';
    guidance = '正規URLの宣言が競合しています。ページの代表にするURLを決め、すべての宣言をそろえてください。';
  } else if (entries.length && !resolvedCanonical) {
    guidance = '正規URLの指定先を解決できません。URLと基準URLを確認してください。';
  } else if (resolvedCanonical) {
    if (!finalUrl) guidance = '想定URLが未入力のため、自己参照かは確認できません。';
    else if (resolvedCanonical !== absoluteTarget(finalUrl)) {
      observed = '別URLを指定中：' + observed;
      guidance = '対象URLと異なる正規URLです。重複ページの統合など、意図した指定か確認してください。';
    } else if (entries.some(e => !/^https?:\/\//i.test(e.raw))) {
      guidance = '相対URLを診断URLに解決できました。絶対URLでの指定が推奨されます。';
    } else {
      status = 'pass';
      guidance = '診断URL自身を正規URLとして宣言しています。';
    }
  }
  if (ignored) {
    if (status === 'pass') status = 'warn';
    observed += ' / head外の宣言 ' + ignored + '件';
    guidance += ' Googleはbody内の正規URL指定を採用しません。宣言位置を確認してください。';
  }
  return { canonical, resolvedCanonical, status, observed, guidance };
}
