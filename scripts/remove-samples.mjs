// Deletes every sample listing: property folders whose property.json has "sample": true.
// Usage: npm run remove-samples            (deletes)
//        npm run remove-samples -- --dry-run (only lists them)
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { PROPERTIES_DIR, propertySlugs, loadProperty } from './lib.mjs';

const dry = process.argv.includes('--dry-run');
const samples = propertySlugs().filter((slug) => loadProperty(slug).property.sample === true);
for (const slug of samples) {
  if (!slug.startsWith('sample-')) {
    console.warn(`skip ${slug}: marked sample but folder name does not start with "sample-"`);
    continue;
  }
  if (!dry) rmSync(join(PROPERTIES_DIR, slug), { recursive: true, force: true });
  console.log(`${dry ? 'would remove' : 'removed'} properties/${slug}`);
}
console.log(`${samples.length} sample listing(s)${dry ? ' found' : ' removed'}.`);
