// Scaffolds a new property folder from properties/_template.
// Usage: npm run new-property -- <slug> "<Project name>" "<City>" "<State>"
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROPERTIES_DIR } from './lib.mjs';

const [slug, project, city = 'Pune', state = 'Maharashtra'] = process.argv.slice(2);
if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !project) {
  console.error('Usage: npm run new-property -- <kebab-slug> "<Project name>" "[City]" "[State]"');
  process.exit(1);
}
const dest = join(PROPERTIES_DIR, slug);
if (existsSync(dest)) {
  console.error(`properties/${slug} already exists`);
  process.exit(1);
}
cpSync(join(PROPERTIES_DIR, '_template'), dest, { recursive: true });
// Values go inside JSON string literals, so escape them (quotes, backslashes).
const esc = (v) => JSON.stringify(String(v)).slice(1, -1);
const today = new Date().toISOString().slice(0, 10);
for (const rel of ['property.json', 'listings/listings.json']) {
  const f = join(dest, rel);
  writeFileSync(
    f,
    readFileSync(f, 'utf8')
      .replaceAll('__SLUG__', esc(slug))
      .replaceAll('__DATE__', today)
      .replaceAll('__TITLE__', esc(`Home at ${project}, ${city}`))
      .replaceAll('__PROJECT__', esc(project))
      .replaceAll('__CITY__', esc(city))
      .replaceAll('__STATE__', esc(state)),
  );
}
console.log(`Created properties/${slug}. Next: run the property-details skill to fill it in.`);
