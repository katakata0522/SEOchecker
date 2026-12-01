import dns from 'node:dns/promises';
import type { LookupAddress } from 'node:dns';
import { isIP, type LookupFunction } from 'node:net';
import { Agent, request } from 'undici';
import { Readable } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate, createInflateRaw } from 'node:zlib';
import { isBlockedIpAddress, normalizeAndValidateInputUrl } from '../shared/urlSecurity.ts';

export function isPublicDestination(address: string): boolean {
  const family = isIP(address);
  if (!family || isBlockedIpAddress(address)) return false;
  if (family === 4) return !address.startsWith('192.88.99.');
  // Only globally routed native unicast IPv6; exclude special-use and transition ranges.
  const [first, second] = address.toLowerCase().split(':').map(s => parseInt(s || '0', 16));
  return first >= 0x2000 && first <= 0x3fff && first !== 0x2002 &&
    !(first === 0x2001 && second < 0x200) && !(first === 0x3fff && second < 0x1000);
}

export function checkedAddresses(records: LookupAddress[], family?: number | string): LookupAddress[] {
  if (!records.length || records.some(r => !isPublicDestination(r.address) || isIP(r.address) !== r.family)) {
    throw new Error('公開ネットワークの接続先を確認できません。');
  }
  const requested = family === 'IPv4' ? 4 : family === 'IPv6' ? 6 : family;
  const selected = requested ? records.filter(r => r.family === requested) : records;
  if (!selected.length) throw new Error('指定のアドレス形式で接続できません。');
  return selected;
}

// This is the socket's lookup, not a separate preflight. TLS still uses the original hostname.
export const lookupPublic: LookupFunction = (host, options, callback) => {
  void dns.lookup(host, { all: true, verbatim: true }).catch(() => {
    throw new Error('ホスト名のIPアドレスを解決できませんでした。');
  }).then(records => {
    const addresses = checkedAddresses(records, options.family);
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  }).catch((error: Error) => callback(error, ''));
};

const transport = new Agent({ connect: { lookup: lookupPublic, timeout: 8500 } });

async function* inflateDeflate(source: AsyncIterable<Buffer>) {
  const chunks = source[Symbol.asyncIterator]();
  try {
    const first = await chunks.next();
    if (first.done) return;
    // Some older HTTP servers send raw DEFLATE under the same content-coding.
    const inflater = (first.value[0] & 0x0f) === 8 ? createInflate() : createInflateRaw();
    async function* withFirstChunk() {
      yield first.value;
      for (let chunk = await chunks.next(); !chunk.done; chunk = await chunks.next()) yield chunk.value;
    }
    yield* Readable.from(withFirstChunk()).compose(inflater);
  } finally {
    await chunks.return?.();
  }
}

export function decodeHttpBody(body: Readable, header: string, status = 200) {
  if ([204, 205, 304].includes(status)) return body;
  const codings = header.toLowerCase().split(',').map(value => value.trim()).filter(Boolean);
  if (codings.length > 5) throw new Error('HTTP圧縮の重ね掛けが上限を超えています。');
  if (codings.some(coding => !['identity', 'gzip', 'x-gzip', 'br', 'deflate'].includes(coding))) {
    throw new Error('未対応のHTTP圧縮形式です。');
  }
  let result = body;
  for (const coding of codings.reverse()) {
    if (coding === 'gzip' || coding === 'x-gzip') result = result.compose(createGunzip());
    else if (coding === 'br') result = result.compose(createBrotliDecompress());
    else if (coding === 'deflate') result = Readable.from(inflateDeflate(result));
  }
  return result;
}

export async function requestPublic(url: string, accept: string, signal: AbortSignal) {
  const validation = normalizeAndValidateInputUrl(url);
  if (!validation.ok || !validation.normalizedUrl) throw new Error(validation.error ?? '接続できないURLです。');
  const target = new URL(validation.normalizedUrl);
  const host = target.hostname.replace(/^\[|\]$/g, '');
  // Node skips lookup for IP literals, so check them at this boundary too.
  if (isIP(host) && !isPublicDestination(host)) throw new Error('公開IPアドレスだけを診断できます。');
  const response = await request(target, { method: 'GET', dispatcher: transport, signal,
    headers: { 'user-agent': 'CrawlLensInspector/1.0', accept, 'accept-language': 'ja,en;q=0.8', 'accept-encoding': 'gzip, deflate, br' } });
  return { response, url: target.href };
}
