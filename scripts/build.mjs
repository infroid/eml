#!/usr/bin/env node
// `npm run build`: the static site (validate + site/build.mjs).
// On Cloudflare Pages (it sets CF_PAGES=1), or with --app, also builds the owner app and the Worker, so the existing
// Pages build command (`npm run build`) deploys the whole thing and nothing has to be changed in the dashboard.
// The GitHub Pages workflow (portfolio.yml) has no CF_PAGES, so it keeps publishing the static site only.
import { spawnSync } from 'node:child_process';

const app = process.env.CF_PAGES === '1' || process.argv.includes('--app');

function run(cmd, env = {}) {
  const r = spawnSync(cmd, { stdio: 'inherit', shell: true, env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run('node scripts/validate.mjs');
run('node site/build.mjs', app ? {} : { STATIC_ONLY: '1' });
if (app) {
  run('npx vite build');
  run('node scripts/build-worker.mjs');
}
