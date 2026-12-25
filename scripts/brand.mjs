// The logo for the static site and the web app, read from brand/ at build time so the artwork has one home.
// Icons are copied to dist/icons/ by site/build.mjs, which every build runs first.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { version } from './design.mjs';
import { ROOT } from './lib.mjs';

/** SVG ready to inline. The two inks become colours from design/eml.css, so evening works; the name comes from the element around it. */
export const inlineSvg = (file, cls) =>
  readFileSync(join(ROOT, 'brand', file), 'utf8')
    .replace(/<title>.*?<\/title>\s*/s, '')
    .replace(/<svg [^>]*?(viewBox="[^"]+")[^>]*>/, `<svg class="${cls}" $1 aria-hidden="true">`)
    .replace(/fill="#06303a"/gi, 'fill="currentColor"')
    .replace(/fill="#5f98a5"/gi, 'fill="var(--leaf)"')
    .replace(/>\s+</g, '><')
    .trim();

/** Bundler constants read by worker/src/brand.ts (esbuild, Vite and Vitest all set them). */
export const brandDefine = {
  __BRAND__: JSON.stringify({ logo: inlineSvg('EaseMyLease.svg', 'eml-logo'), symbol: inlineSvg('symbol.svg', 'eml-logo') }),
  __DESIGN__: JSON.stringify(version),
};
