// Shared helpers for portfolio scripts.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PROPERTIES_DIR = join(ROOT, 'properties');

export const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

/** Property folders, skipping ones that start with "_" (templates). */
export function propertySlugs() {
  return readdirSync(PROPERTIES_DIR)
    .filter((d) => !d.startsWith('_') && !d.startsWith('.'))
    .filter((d) => statSync(join(PROPERTIES_DIR, d)).isDirectory())
    .sort();
}

export function loadProperty(slug) {
  const dir = join(PROPERTIES_DIR, slug);
  const opt = (rel) => (existsSync(join(dir, rel)) ? readJson(join(dir, rel)) : undefined);
  return {
    slug,
    dir,
    property: readJson(join(dir, 'property.json')),
    research: opt('research/market-research.json'),
    listings: opt('listings/listings.json'),
  };
}

/** Read a dotted path like "unit.parking.covered". */
export const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
