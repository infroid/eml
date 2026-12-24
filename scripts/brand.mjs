// Logo and icons for the web app, taken from brand/ at build time so the artwork has one home.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ROOT } from './lib.mjs';

/** SVG ready to inline: colour comes from CSS (.brand), the accessible name from the element around it. */
const inlineSvg = (file, cls) =>
  readFileSync(join(ROOT, 'brand', file), 'utf8')
    .replace(/<title>.*?<\/title>\s*/s, '')
    .replace(/<svg [^>]*?(viewBox="[^"]+")[^>]*>/, `<svg class="${cls}" $1 aria-hidden="true">`)
    .replaceAll('fill="#10362C"', 'fill="currentColor"')
    .replace(/>\s+</g, '><')
    .trim();

/** Bundler constant read by worker/src/brand.ts (esbuild, Vite and Vitest all set it). */
export const brandDefine = { __BRAND__: JSON.stringify({ logo: inlineSvg('EaseMyLease.svg', 'logo'), symbol: inlineSvg('symbol.svg', 'symbol') }) };

const ICONS = ['favicon.svg', 'favicon.ico', 'web/apple-touch-icon.png', 'web/icon-192.png', 'web/icon-512.png', 'web/site.webmanifest'];

export function copyIcons(dist) {
  mkdirSync(join(dist, 'icons'), { recursive: true });
  for (const f of ICONS) copyFileSync(join(ROOT, 'brand', f), join(dist, 'icons', basename(f)));
}
