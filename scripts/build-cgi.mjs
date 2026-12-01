import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {cp, mkdir} from 'node:fs/promises';
import {build as viteBuild} from 'vite';
import {build as bundle} from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2];
if (!/^\/(?:[a-z0-9-]+\/)+$/.test(base ?? '')) throw new Error('Expected a subdirectory such as /crawllens-preview/');
const out = path.join(root,'build-cgi');
await viteBuild({root,base});
await mkdir(path.join(out,'private','dist'), {recursive:true});
await cp(path.join(root,'dist','index.html'),path.join(out,'private','dist','index.html'));
await mkdir(path.join(out,'public'), {recursive:true});
for (const entry of ['assets','favicon.svg','og-image.jpg']) {
  await cp(path.join(root,'dist',entry),path.join(out,'public',entry),{recursive:true});
}
await bundle({
  absWorkingDir:root, entryPoints:['scripts/cgi-handler.cjs'], bundle:true, platform:'node', target:'node24',
  format:'cjs', outfile:path.join(out,'private','handler.cjs'), external:['vite'],
  define:{'import.meta.url':'crawllensModuleUrl','process.env.NODE_ENV':'"production"','process.env.CRAWLLENS_CGI':'"1"'},
  banner:{js:'const crawllensModuleUrl = require("node:url").pathToFileURL(__filename).href;'}
});
