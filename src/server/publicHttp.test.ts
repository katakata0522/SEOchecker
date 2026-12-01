import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { brotliCompressSync, deflateRawSync, deflateSync, gzipSync } from 'node:zlib';
import { checkedAddresses, decodeHttpBody, requestPublic } from './publicHttp.ts';

test('socket address selection validates the complete answer then respects the requested address family', async () => {
  const records = [{ address: '1.1.1.1', family: 4 }, { address: '2606:4700:4700::1111', family: 6 }];
  assert.deepEqual(checkedAddresses(records), records);
  assert.deepEqual(checkedAddresses(records, 'IPv6'), [records[1]]);
  assert.throws(() => checkedAddresses([]));
  assert.throws(() => checkedAddresses([...records, { address: '127.0.0.1', family: 4 }], 6));
  assert.throws(() => checkedAddresses([{ address: '1.1.1.1', family: 6 }]));
  await assert.rejects(requestPublic('file:///example', 'text/plain', AbortSignal.timeout(500)));
});

test('HTTP content-coding decodes standard, legacy and stacked encodings', async () => {
  const expected = Buffer.from('古典資料の公開目録と閲覧の手引き');
  const cases: [string, Buffer][] = [
    ['identity', expected], ['deflate', deflateSync(expected)], ['deflate', deflateRawSync(expected)],
    ['gzip', gzipSync(expected)], ['br', brotliCompressSync(expected)],
    ['gzip, br', brotliCompressSync(gzipSync(expected))],
  ];
  for (const [coding, bytes] of cases) {
    const input = Readable.from([bytes.subarray(0, 1), bytes.subarray(1)]);
    assert.deepEqual(await buffer(decodeHttpBody(input, coding)), expected, coding);
  }
});

test('bodyless HTTP statuses keep their status and compressed responses use bounded decoding', async () => {
  for (const status of [204, 205, 304]) {
    const empty = Readable.from([]);
    assert.deepEqual(await buffer(decodeHttpBody(empty, 'gzip', status)), Buffer.alloc(0));
  }
  assert.throws(() => decodeHttpBody(Readable.from([]), 'gzip,gzip,gzip,gzip,gzip,gzip'), /上限/);
  assert.throws(() => decodeHttpBody(Readable.from([]), 'unrecognized, gzip'), /未対応/);
});
