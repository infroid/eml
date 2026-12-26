// What an edit changes, field by field, in the words an admin reads.
import { PORTALS, ROOMS, cap, inr, longDate, plural, sqft } from '../../design/html';

const LABELS: Record<string, string> = {
  title: 'Headline', summary: 'One line about it', description: 'Description', category: 'Type', highlights: 'Highlights',
  'location.city': 'City', 'location.locality': 'Area', 'location.society': 'Society', 'location.line': 'Address', 'location.pincode': 'Pin code', 'location.mapsUrl': 'Map link', 'location.pin': 'Place on the map',
  'unit.configuration': 'Size', 'unit.bedrooms': 'Bedrooms', 'unit.bathrooms': 'Bathrooms', 'unit.carpetAreaSqft': 'Carpet area', 'unit.floor': 'Floor', 'unit.totalFloors': 'Floors in the building', 'unit.furnishing': 'Furnishing', 'unit.furnishingItems': 'What stays in it',
  'rental.maintenanceMonthly': 'Maintenance', 'rental.maintenanceIncluded': 'Maintenance included', 'rental.leaseTermMonths': 'Lease in months', 'rental.petsAllowed': 'Pets allowed', 'rental.preferredTenants': 'Suits',
  'amenities.unit': 'In the home', 'amenities.society': 'In the society', videos: 'Videos', portalLinks: 'Also listed on',
  'contact.name': 'Name shown', 'contact.phone': 'Phone number', 'contact.publishPhone': 'Phone number shown', flatNumber: 'Flat number (private)', notes: 'Notes (private)',
};
const GROUPS = new Set(['location', 'unit', 'rental', 'amenities', 'contact']);
/** Set by the server or the admin, or shown elsewhere on the page: not something the owner changed. */
const OTHER = new Set(['id', 'slug', 'status', 'edit', 'reviewNote', 'photos', 'missing', 'confirmDue', 'lastConfirmedAt', 'createdAt', 'updatedAt', 'submittedAt', 'publishedAt', 'ownerEmail', 'checks', 'live']);
/** The owner's fields by name: "location.city". */
function fields(l: any) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(l)) {
    if (GROUPS.has(k)) for (const [inner, x] of Object.entries(v ?? {})) out[`${k}.${inner}`] = x;
    else if (!OTHER.has(k)) out[k] = v;
  }
  return out;
}

function say(key: string, v: any): string {
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return 'Nothing';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (key === 'videos') return v.map((x: any) => `youtu.be/${x.youtubeId}`).join(', ');
  if (key === 'portalLinks') return v.map((x: any) => `${PORTALS[x.platform] ?? 'Another site'}: ${x.url}`).join('\n');
  if (key === 'location.pin') return `${v.lat}, ${v.lng}${v.about ? ', shown as an area of about 300 m' : ', shown as a pin'}`;
  if (key === 'unit.carpetAreaSqft') return sqft(v) ?? '0 sq ft';
  if (key === 'rental.maintenanceMonthly') return inr(v);
  return Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : x)).join(', ') : typeof v === 'object' ? JSON.stringify(v) : cap(v);
}

/** "a, b and c" */
const listed = (x: unknown[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : String(x[0] ?? ''));

export type Change = { key: string; label: string; was: string; now: string };
/** `l` as the admin gets it from the queue: the owner's version, with the live one beside it. */
export function changesOf(l: any): Change[] {
  if (!l.live) return [];
  const [was, now] = [fields(l.live), fields(l)];
  const out = [...new Set([...Object.keys(LABELS), ...Object.keys(was), ...Object.keys(now)])].filter((k) => say(k, was[k]) !== say(k, now[k])).map((key) => ({ key, label: LABELS[key] ?? key, // a field without words here is still shown
    was: say(key, was[key]), now: say(key, now[key]) }));
  const before = new Map<string, any>(l.live.photos.map((p: any) => [p.id, p]));
  const added: number[] = l.photos.flatMap((p: any, i: number) => (before.has(p.id) ? [] : [i + 1])), removed = l.live.photos.length - (l.photos.length - added.length);
  const fresh = added.length ? ` ${added.length === 1 ? 'Photo' : 'Photos'} ${listed(added)} ${added.length === 1 ? 'is' : 'are'} new.` : '';
  if (added.length || removed) out.push({ key: 'photos', label: 'Photos', was: plural(l.live.photos.length, 'photo'), now: `${plural(l.photos.length, 'photo')}.${fresh}${removed ? ` ${removed} ${removed === 1 ? 'is' : 'are'} removed.` : ''}` });
  const words = (p: any) => [p.alt, p.room && (ROOMS[p.room] ?? cap(p.room))].filter(Boolean).join(', ') || 'Nothing';
  l.photos.forEach((p: any, i: number) => { const b = before.get(p.id); if (b && words(b) !== words(p)) out.push({ key: `photo-${p.id}`, label: `Words on photo ${i + 1}`, was: words(b), now: words(p) }); });
  return out;
}
/** "headline, city and photos" */
export function changedWords(list: Change[]) {
  const words = [...new Set(list.map((c) => (c.key.startsWith('photo') ? 'photos' : c.label.replace(' (private)', '').toLowerCase())))];
  if (words.length > 3) return `${words.slice(0, 2).join(', ')} and ${words.length - 2} more things`;
  return listed(words);
}
/** "25 December 2026, 9:04 pm" where the reader is. */
export const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric', hour: 'numeric', minute: '2-digit' });
export const day = (iso: string) => longDate(iso.slice(0, 10));
