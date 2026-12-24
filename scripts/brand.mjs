// The logo for the static site and the web app, read from brand/ at build time so the artwork has one home.
// Icons are copied to dist/icons/ by site/build.mjs, which every build runs first.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

/** SVG ready to inline: colour comes from CSS (.brand), the accessible name from the element around it. */
export const inlineSvg = (file, cls) =>
  readFileSync(join(ROOT, 'brand', file), 'utf8')
    .replace(/<title>.*?<\/title>\s*/s, '')
    .replace(/<svg [^>]*?(viewBox="[^"]+")[^>]*>/, `<svg class="${cls}" $1 aria-hidden="true">`)
    .replaceAll('fill="#10362C"', 'fill="currentColor"')
    .replace(/>\s+</g, '><')
    .trim();

/** Bundler constant read by worker/src/brand.ts (esbuild, Vite and Vitest all set it). */
export const brandDefine = { __BRAND__: JSON.stringify({ logo: inlineSvg('EaseMyLease.svg', 'logo'), symbol: inlineSvg('symbol.svg', 'symbol') }) };
