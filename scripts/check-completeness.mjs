// Reports which fields are still missing before a property can be listed.
// Usage: node scripts/check-completeness.mjs [slug] [--json]
import { join } from 'node:path';
import { ROOT, propertySlugs, loadProperty, readJson, getPath } from './lib.mjs';

const schema = readJson(join(ROOT, 'schema', 'property.schema.json'));
const required = schema['x-requiredForListing'];
// Fields that only make sense for homes (BHK, bedrooms...). Skipped for other categories.
const homeOnly = new Set(schema['x-residentialOnly'] ?? []);
const HOME_CATEGORIES = new Set(['residential', 'holiday-home', undefined]);
const minimums = schema['x-minimums'];
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const only = args.find((a) => !a.startsWith('--'));
const report = [];

for (const slug of only ? [only] : propertySlugs()) {
  const { property, research, listings } = loadProperty(slug);
  if (property.sample) continue; // demo listings are not checked
  const missing = required.filter((f) => {
    // Maintenance amount is not needed when it is included in the rent.
    if (f === 'rental.maintenanceMonthly' && property.rental?.maintenanceIncluded === true) return false;
    if (homeOnly.has(f) && !HOME_CATEGORIES.has(property.category)) return false;
    const v = getPath(property, f);
    return v == null || v === '' || (Array.isArray(v) && v.length === 0);
  });
  const short = Object.entries(minimums)
    .map(([f, min]) => ({ field: f, have: (getPath(property, f) ?? []).length, min }))
    .filter((x) => x.have < x.min);
  const total = required.filter((f) => !(homeOnly.has(f) && !HOME_CATEGORIES.has(property.category))).length + Object.keys(minimums).length;
  const score = Math.round(((total - missing.length - short.length) / total) * 100);
  report.push({
    slug,
    status: property.status,
    completeness: score,
    missing,
    belowMinimum: short,
    hasResearch: !!research,
    liveListings: (listings?.platforms ?? []).filter((x) => x.status === 'live').map((x) => x.platform),
    openQuestions: property.openQuestions ?? [],
  });
}

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  for (const r of report) {
    console.log(`\n${r.slug}  [${r.status}]  ${r.completeness}% complete`);
    if (r.missing.length) console.log(`  Missing: ${r.missing.join(', ')}`);
    for (const s of r.belowMinimum) console.log(`  Need ${s.min}+ ${s.field} (have ${s.have})`);
    console.log(`  Market research: ${r.hasResearch ? 'yes' : 'no'}   Live on: ${r.liveListings.join(', ') || 'none'}`);
    if (r.openQuestions.length) console.log(`  Open questions:\n${r.openQuestions.map((q) => `    - ${q}`).join('\n')}`);
  }
}
