// Validates every property folder against the JSON schemas and checks media files exist.
// Usage: node scripts/validate.mjs [slug]
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, propertySlugs, loadProperty, readJson } from './lib.mjs';

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const schema = (name) => ajv.compile(readJson(join(ROOT, 'schema', name)));
const validators = {
  property: schema('property.schema.json'),
  research: schema('market-research.schema.json'),
  listings: schema('listings.schema.json'),
};

const only = process.argv[2];
const slugs = only ? [only] : propertySlugs();
let failed = 0;

for (const slug of slugs) {
  const errors = [];
  const p = loadProperty(slug);
  const check = (kind, data, file) => {
    if (data === undefined) return; // file absent
    if (!validators[kind](data)) {
      for (const e of validators[kind].errors) errors.push(`${file}: ${e.instancePath || '/'} ${e.message}`);
    }
  };
  check('property', p.property, 'property.json');
  check('research', p.research, 'research/market-research.json');
  check('listings', p.listings, 'listings/listings.json');

  if (p.property.slug !== slug) errors.push(`property.json: slug "${p.property.slug}" must match folder "${slug}"`);
  for (const [f, d] of [['research', p.research], ['listings', p.listings]]) {
    if (d != null && d.slug !== slug) errors.push(`${f}: slug "${d.slug}" must match folder "${slug}"`);
  }
  const images = p.property.media?.images ?? [];
  for (const img of images) {
    if (!existsSync(join(p.dir, 'media', img.file))) errors.push(`media/${img.file} is listed but missing`);
  }
  if (images.filter((i) => i.cover).length > 1) errors.push('only one image may have cover: true');

  if (errors.length) {
    failed++;
    console.error(`✗ ${slug}`);
    for (const e of errors) console.error(`  - ${e}`);
  } else {
    console.log(`✓ ${slug}`);
  }
}
if (failed) process.exit(1);
