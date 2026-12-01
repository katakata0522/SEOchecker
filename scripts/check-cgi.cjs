'use strict';

const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const prefix = process.argv[2] || '/preview/crawllens/';
assert.match(prefix, /^\/(?:[a-z0-9-]+\/)+$/);
const base = 'https://preview.example' + prefix;

function request(route, method='GET', body='') {
  const run = spawnSync(process.execPath, [path.resolve('build-cgi/private/handler.cjs')], {
    input:body, encoding:'utf8',
    env:{...process.env, APP_URL:base, REQUEST_URI:prefix+route, REQUEST_METHOD:method, REMOTE_ADDR:'127.0.0.1'}
  });
  assert.equal(run.status,0,run.stderr);
  return JSON.parse(run.stdout);
}
assert.deepEqual(JSON.parse(request('api/health').body), {ok:true});
const guide = request('?bot=Googlebot');
assert.equal(guide.status,200);
assert.ok(guide.body.includes(base+'?bot=googlebot') && guide.body.includes(prefix+'assets/'));
assert.ok(guide.body.includes(base+'og-image.jpg'));
assert.ok(guide.body.includes('data-site-origin="https://preview.example"'));
assert.equal(request('?bot=unknown-guide').status,404);
assert.equal(request('api/inspect-manual','POST','{').status,400);
const manual = request('api/inspect-manual','POST',JSON.stringify({html:'<title>検証</title>'}));
assert.equal(manual.status,200);
const report = JSON.parse(manual.body).report;
assert.equal(report.meta.title,'検証');
assert.equal(report.robots.bots.length,13);
assert.equal(report.seoChecks.length,10);
console.log('CGI health, subdirectory assets and canonical, 404, invalid input and manual inspection passed.');
