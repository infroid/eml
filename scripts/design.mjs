// The shared stylesheet and page script (design/) as the files every page links: /eml.css and /eml.js. /eml-map.js is only on the map.
// `version` changes with their content, so browsers can keep them for a year (see dist/_headers).
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

const bundle = (entry) => buildSync({ entryPoints: [join(ROOT, 'design', entry)], bundle: true, minify: true, write: false, format: 'iife', target: ['es2022', 'chrome110', 'safari16.4', 'firefox115'], legalComments: 'none' }).outputFiles[0].text;
export const css = bundle('eml.css').trim();
export const js = bundle('page.ts').trim();
export const mapJs = bundle('map.ts').trim();
export const version = createHash('sha256').update(css).update(js).update(mapJs).digest('hex').slice(0, 10);
