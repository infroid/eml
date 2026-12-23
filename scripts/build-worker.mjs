#!/usr/bin/env node
// Bundles the Worker into dist/_worker.js (Cloudflare Pages "advanced mode") and writes dist/_routes.json.
// _routes.json is what protects the free 100k requests/day: static pages and assets bypass the Worker entirely;
// only the dynamic paths below invoke it.
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

const dist = join(ROOT, 'dist');
mkdirSync(dist, { recursive: true });

const result = await build({
  entryPoints: [join(ROOT, 'worker/src/index.ts')],
  outfile: join(dist, '_worker.js'),
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  mainFields: ['module', 'main'],
  conditions: ['workerd', 'worker', 'browser', 'import'],
  external: ['node:*', 'cloudflare:*'],
  minify: true,
  legalComments: 'none',
  metafile: true,
  logLevel: 'info',
});

writeFileSync(
  join(dist, '_routes.json'),
  JSON.stringify(
    {
      version: 1,
      include: ['/api/*', '/auth/*', '/media/*', '/mcp', '/authorize', '/oauth/*', '/.well-known/*', '/browse', '/l/*'],
      exclude: [],
    },
    null,
    2,
  ) + '\n',
);
const kb = Math.round(Object.values(result.metafile.outputs)[0].bytes / 1024);
console.log(`dist/_worker.js ${kb} KB, dist/_routes.json written`);
