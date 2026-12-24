#!/usr/bin/env node
// Bundles the Worker into dist/_worker.js (Cloudflare Pages "advanced mode") and writes dist/_routes.json.
// _routes.json is what protects the free 100k requests/day: static pages and assets bypass the Worker entirely;
// only the dynamic paths below invoke it.
import { build } from 'esbuild';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brandDefine, copyIcons } from './brand.mjs';
import { ROOT } from './lib.mjs';

const dist = join(ROOT, 'dist');
mkdirSync(dist, { recursive: true });
copyIcons(dist);

// Migrations are embedded so the Worker can bring its own schema up to date (worker/src/services/migrate.ts).
const migrations = readdirSync(join(ROOT, 'migrations'))
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((name) => ({ name, sql: readFileSync(join(ROOT, 'migrations', name), 'utf8') }));

const result = await build({
  define: { __MIGRATIONS__: JSON.stringify(migrations), ...brandDefine },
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
      include: ['/api/*', '/auth/*', '/media/*', '/mcp', '/authorize', '/oauth/*', '/.well-known/*', '/browse', '/l/*', '/sitemap-listings.xml'],
      exclude: [],
    },
    null,
    2,
  ) + '\n',
);
const kb = Math.round(Object.values(result.metafile.outputs)[0].bytes / 1024);
console.log(`dist/_worker.js ${kb} KB, dist/_routes.json written`);
