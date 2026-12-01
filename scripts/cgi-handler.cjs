'use strict';

const serverless = require('serverless-http');
const {createApp} = require('../server.ts');

async function main() {
  const base = new URL(process.env.APP_URL);
  const request = new URL(process.env.REQUEST_URI, base.origin);
  const prefix = base.pathname.replace(/\/+$/, '') + '/';
  if (request.origin !== base.origin || !request.pathname.startsWith(prefix)) throw new Error('Invalid request path');
  const route = '/' + request.pathname.slice(prefix.length);
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) throw new Error('Request too large');
    chunks.push(chunk);
  }
  const method = process.env.REQUEST_METHOD;
  const handler = serverless(await createApp());
  const result = await handler({
    version: '2.0', rawPath: route, rawQueryString: request.search.slice(1),
    requestContext: {http: {method, sourceIp: process.env.REMOTE_ADDR || 'unknown'}},
    headers: {host: base.host, 'content-type': 'application/json', 'content-length': String(size)},
    body: Buffer.concat(chunks).toString('utf8')
  }, {});
  const body = result.isBase64Encoded ? Buffer.from(result.body,'base64').toString('utf8') : result.body;
  process.stdout.write(JSON.stringify({status: result.statusCode, type: result.headers['content-type'], body}));
}

main().catch(() => { process.exitCode = 1; });
