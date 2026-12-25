import { type Actor, type Env, HttpError } from '../env';
import { assertCanCreate, assertCanEdit, assertHumanAdmin, canSeePrivate } from '../permissions';
import { CreateListing, ListingPatch, type SearchFilters } from '../schemas';
import { isPlainObject, mergeData, now, slugify, uuid } from '../util';
import { audit } from './audit';

export const MAX_PHOTOS = 25;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_ACTIVE_LISTINGS_PER_OWNER = 10;
export const MIN_PHOTOS_TO_SUBMIT = 3;
export const CONFIRM_EVERY_DAYS = 30;
/** A live listing nobody has confirmed for this long goes offline by itself (the owner re-opens it with one tap). */
export const PAUSE_AFTER_DAYS = CONFIRM_EVERY_DAYS + 7;

export interface ListingRow {
  id: string;
  owner_id: string;
  slug: string;
  status: string;
  category: string;
  city: string | null;
  locality: string | null;
  society: string | null;
  bedrooms: number | null;
  rent: number | null;
  furnishing: string | null;
  title: string;
  summary: string | null;
  data: string;
  private: string;
  review_note: string | null;
  source: string | null;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  published_at: string | null;
  last_confirmed_at: string | null;
}

export interface PhotoRow {
  id: string;
  listing_id: string;
  position: number;
  room: string | null;
  alt: string | null;
  content_type: string;
  bytes: number;
}

const parse = (s: string): Record<string, any> => {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
};

const photoUrl = (p: PhotoRow) => `/media/${p.listing_id}/${p.id}`;
const daysSince = (iso: string | null) => (iso ? (Date.now() - Date.parse(iso)) / 86_400_000 : Infinity);

// ---------- views ----------

/** What anyone on the internet may see. A whitelist: new fields stay hidden until added here. */
export function publicView(row: ListingRow, photos: PhotoRow[]) {
  const d = parse(row.data);
  const priv = parse(row.private);
  const c = priv.contact ?? {};
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    description: d.description ?? null,
    category: row.category,
    highlights: d.highlights ?? [],
    location: {
      city: row.city,
      locality: row.locality,
      society: row.society,
      mapsUrl: d.location?.mapsUrl ?? null,
    },
    unit: d.unit ?? {},
    rental: d.rental ?? {},
    amenities: d.amenities ?? {},
    videos: d.videos ?? [],
    portalLinks: d.portalLinks ?? [],
    project: d.project ?? null,
    nearby: d.nearby ?? [],
    sitePage: d.sitePage ?? null,
    photos: photos.map((p) => ({ url: photoUrl(p), alt: p.alt, room: p.room })),
    // The phone number appears only when the owner opted in AND an admin approved the listing (it is published).
    contact: { name: c.name ?? null, phone: c.publishPhone ? (c.phone ?? null) : null },
    publishedAt: row.published_at,
  };
}

export function ownerView(row: ListingRow, photos: PhotoRow[]) {
  const d = parse(row.data);
  const priv = parse(row.private);
  return {
    id: row.id,
    slug: row.slug,
    status: row.status,
    reviewNote: row.review_note,
    title: row.title,
    summary: row.summary,
    description: d.description ?? null,
    category: row.category,
    highlights: d.highlights ?? [],
    location: { ...(d.location ?? {}), city: row.city, locality: row.locality, society: row.society },
    unit: d.unit ?? {},
    rental: d.rental ?? {},
    amenities: d.amenities ?? {},
    videos: d.videos ?? [],
    portalLinks: d.portalLinks ?? [],
    project: d.project ?? null,
    nearby: d.nearby ?? [],
    sitePage: d.sitePage ?? null,
    contact: priv.contact ?? {},
    flatNumber: priv.flatNumber ?? null,
    notes: priv.notes ?? null,
    photos: photos.map((p) => ({ id: p.id, url: photoUrl(p), alt: p.alt, room: p.room })),
    missing: missingForSubmit(row, photos),
    confirmDue: row.status === 'published' && daysSince(row.last_confirmed_at ?? row.published_at) >= CONFIRM_EVERY_DAYS,
    lastConfirmedAt: row.last_confirmed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    submittedAt: row.submitted_at,
    publishedAt: row.published_at,
  };
}

export function missingForSubmit(row: ListingRow, photos: PhotoRow[]): string[] {
  const d = parse(row.data);
  const priv = parse(row.private);
  const need: [string, unknown][] = [
    ['title', row.title],
    ['summary', row.summary],
    ['description', d.description],
    ['location.city', row.city],
    ['location.locality', row.locality],
    ['unit.configuration', d.unit?.configuration],
    ['unit.bedrooms', row.bedrooms],
    ['unit.carpetAreaSqft', d.unit?.carpetAreaSqft],
    ['unit.furnishing', row.furnishing],
    ['rental.expectedRent', row.rent],
    ['rental.securityDeposit', d.rental?.securityDeposit],
    ['rental.availableFrom', d.rental?.availableFrom],
    ['contact.name', priv.contact?.name],
    ['contact.phone', priv.contact?.phone],
  ];
  const missing = need.filter(([, v]) => v === undefined || v === null || v === '').map(([k]) => k);
  // Tenants must have a way to reach the owner: a published phone number, or at least one portal link.
  if (!priv.contact?.publishPhone && !(d.portalLinks ?? []).length) missing.push('contact method (publish your phone number or add a portal link)');
  if (photos.length < MIN_PHOTOS_TO_SUBMIT) missing.push(`photos (need ${MIN_PHOTOS_TO_SUBMIT}, have ${photos.length})`);
  return missing;
}

// ---------- reads ----------

async function photosFor(env: Env, listingId: string) {
  const { results } = await env.DB.prepare('SELECT * FROM photos WHERE listing_id = ? ORDER BY position, created_at').bind(listingId).all<PhotoRow>();
  return results;
}

async function rowById(env: Env, id: string) {
  return env.DB.prepare('SELECT * FROM listings WHERE id = ?').bind(id).first<ListingRow>();
}

/** The listing if the actor may edit it; 404 otherwise (no hint that someone else's listing exists). */
async function editableRow(env: Env, actor: Actor, id: string) {
  const row = await rowById(env, id);
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  assertCanEdit(actor, row.owner_id);
  return row;
}

export async function getOwnerListing(env: Env, actor: Actor, id: string) {
  const row = await editableRow(env, actor, id);
  return ownerView(row, await photosFor(env, id));
}

/** Public lookup by slug or id; published listings only. */
export async function getPublicListing(env: Env, slugOrId: string) {
  const row = await env.DB.prepare("SELECT * FROM listings WHERE (slug = ?1 OR id = ?1) AND status = 'published'").bind(slugOrId).first<ListingRow>();
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  return publicView(row, await photosFor(env, row.id));
}

/** The public page as it would look, for the owner (or admin) while the listing is not live. Anyone else gets a 404. */
export async function getPreview(env: Env, actor: Actor, slugOrId: string) {
  const row = await env.DB.prepare('SELECT * FROM listings WHERE slug = ?1 OR id = ?1').bind(slugOrId).first<ListingRow>();
  if (!row || !canSeePrivate(actor, row.owner_id)) throw new HttpError(404, 'not_found', 'Listing not found');
  return { listing: publicView(row, await photosFor(env, row.id)), status: row.status };
}

/** Own listing (any status) or a published one: used by get_listing so one tool serves both. */
export async function getListingForActor(env: Env, actor: Actor | null, slugOrId: string) {
  const row = await env.DB.prepare('SELECT * FROM listings WHERE slug = ?1 OR id = ?1').bind(slugOrId).first<ListingRow>();
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  const photos = await photosFor(env, row.id);
  if (actor && canSeePrivate(actor, row.owner_id)) return { scope: 'owner' as const, listing: ownerView(row, photos) };
  if (row.status !== 'published') throw new HttpError(404, 'not_found', 'Listing not found');
  return { scope: 'public' as const, listing: publicView(row, photos) };
}

export async function myListings(env: Env, actor: Actor) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM listings WHERE owner_id = ? AND status != 'archived' ORDER BY updated_at DESC LIMIT 100",
  )
    .bind(actor.id)
    .all<ListingRow>();
  const out = [];
  for (const r of results) out.push(ownerView(r, await photosFor(env, r.id)));
  return out;
}

/** Size and monthly cost of a listing, read from its data for search results: the same rules as design/html.ts. */
const CARPET = "COALESCE(json_extract(l.data, '$.unit.carpetWithBalconiesSqft'), json_extract(l.data, '$.unit.carpetAreaSqft'))";
const MONTHLY = "(l.rent + CASE WHEN json_extract(l.data, '$.rental.maintenanceIncluded') THEN 0 ELSE COALESCE(json_extract(l.data, '$.rental.maintenanceMonthly'), 0) END)";
const ORDER: Record<SearchFilters['sort'], string> = { new: '', rent: `${MONTHLY} ASC NULLS LAST, `, size: `${CARPET} DESC NULLS LAST, `, space: `CAST(${CARPET} AS REAL) / NULLIF(${MONTHLY}, 0) DESC NULLS LAST, ` };

export async function searchPublic(env: Env, f: SearchFilters) {
  const where = ["l.status = 'published'"];
  const args: unknown[] = [];
  const add = (sql: string, v: unknown) => (where.push(sql), args.push(v));
  if (f.city) add('l.city = ? COLLATE NOCASE', f.city);
  if (f.category) add('l.category = ?', f.category);
  if (f.bedrooms !== undefined) add('l.bedrooms = ?', f.bedrooms);
  if (f.furnishing) add('l.furnishing = ?', f.furnishing);
  if (f.min_rent !== undefined) add(`${MONTHLY} >= ?`, f.min_rent);
  if (f.max_rent !== undefined) add(`${MONTHLY} <= ?`, f.max_rent);
  if (f.q) {
    const like = `%${f.q.replace(/[%_\\]/g, (c) => '\\' + c)}%`;
    where.push("(l.title LIKE ? ESCAPE '\\' OR l.society LIKE ? ESCAPE '\\' OR l.locality LIKE ? ESCAPE '\\')");
    args.push(like, like, like);
  }
  const pageSize = 20;
  const sql = `SELECT l.slug, l.title, l.summary, l.city, l.locality, l.society, l.category, l.bedrooms, l.rent, l.furnishing, l.published_at,
      ${CARPET} AS carpet, json_extract(l.data, '$.unit.superBuiltUpAreaSqft') AS built, ${MONTHLY} AS monthly, json_extract(l.data, '$.rental.availableFrom') AS available_from,
      l.id AS id, (SELECT id FROM photos p WHERE p.listing_id = l.id ORDER BY position, created_at LIMIT 1) AS cover
    FROM listings l WHERE ${where.join(' AND ')} ORDER BY ${ORDER[f.sort]}l.published_at DESC LIMIT ? OFFSET ?`;
  const { results } = await env.DB.prepare(sql)
    .bind(...args, pageSize + 1, (f.page - 1) * pageSize)
    .all<any>();
  const more = results.length > pageSize;
  return {
    page: f.page,
    hasMore: more,
    results: results.slice(0, pageSize).map((r) => ({
      slug: r.slug,
      title: r.title,
      summary: r.summary,
      city: r.city,
      locality: r.locality,
      society: r.society,
      category: r.category,
      bedrooms: r.bedrooms,
      rent: r.rent,
      furnishing: r.furnishing,
      monthly: r.monthly,
      area: r.carpet ?? r.built,
      areaKind: r.carpet != null ? 'carpet' : r.built != null ? 'super built-up' : null,
      availableFrom: r.available_from,
      cover: r.cover ? `/media/${r.id}/${r.cover}` : null,
    })),
  };
}

/** Every city with a live home, for the city choice on /browse. */
export async function liveCities(env: Env): Promise<string[]> {
  const { results } = await env.DB.prepare("SELECT DISTINCT city FROM listings WHERE status = 'published' AND city IS NOT NULL ORDER BY city").all<{ city: string }>();
  return results.map((r) => r.city);
}

// ---------- writes ----------

function splitInput(input: Record<string, any>, base?: ListingRow) {
  const d = base ? parse(base.data) : {};
  const priv = base ? parse(base.private) : {};
  const { title, summary, category, location, unit, rental, contact, flatNumber, notes, ...rest } = input;
  const nextData = mergeData(d, rest); // description, highlights, amenities, videos, portalLinks
  if (location) nextData.location = { ...(d.location ?? {}), ...location };
  if (unit) nextData.unit = { ...(d.unit ?? {}), ...unit };
  if (rental) nextData.rental = { ...(d.rental ?? {}), ...rental };
  const nextPriv = { ...priv };
  if (contact) nextPriv.contact = { ...(priv.contact ?? {}), ...contact };
  if (flatNumber !== undefined) nextPriv.flatNumber = flatNumber;
  if (notes !== undefined) nextPriv.notes = notes;
  return { nextData, nextPriv };
}

/** Search columns follow the data. A key that is absent keeps the row's value (imported rows keep city only in the column);
 *  a key set to null on purpose clears it. */
function columnsFrom(row: Partial<ListingRow>, data: Record<string, any>) {
  const pick = (obj: Record<string, any> | undefined, key: string, fallback: unknown) => (obj && key in obj ? obj[key] : fallback) ?? null;
  return {
    city: pick(data.location, 'city', row.city),
    locality: pick(data.location, 'locality', row.locality),
    society: pick(data.location, 'society', row.society),
    bedrooms: pick(data.unit, 'bedrooms', row.bedrooms),
    rent: pick(data.rental, 'expectedRent', row.rent),
    furnishing: pick(data.unit, 'furnishing', row.furnishing),
  };
}

export async function createListing(env: Env, actor: Actor, raw: unknown) {
  assertCanCreate(actor);
  const parsed = CreateListing.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, 'invalid_input', 'Invalid listing', parsed.error.issues);
  if (actor.role !== 'admin') {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM listings WHERE owner_id = ? AND status != 'archived'").bind(actor.id).first<{ n: number }>();
    if ((n?.n ?? 0) >= MAX_ACTIVE_LISTINGS_PER_OWNER) throw new HttpError(429, 'quota', `Limit of ${MAX_ACTIVE_LISTINGS_PER_OWNER} active listings per owner`);
  }
  const input = parsed.data as Record<string, any>;
  const { nextData, nextPriv } = splitInput(input);
  const id = uuid();
  const t = now();
  const slug = `${slugify(input.title)}-${id.slice(0, 6)}`;
  const cols = columnsFrom({}, nextData);
  await env.DB.prepare(
    `INSERT INTO listings (id, owner_id, slug, status, category, city, locality, society, bedrooms, rent, furnishing, title, summary, data, private, created_at, updated_at)
     VALUES (?,?,?,'draft',?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  )
    .bind(id, actor.id, slug, input.category ?? 'residential', cols.city, cols.locality, cols.society, cols.bedrooms, cols.rent, cols.furnishing, input.title, input.summary ?? null, JSON.stringify(nextData), JSON.stringify(nextPriv), t, t)
    .run();
  await audit(env, actor, 'create', id);
  return getOwnerListing(env, actor, id);
}

/** Only these may change on an approved listing without a new review. Everything else goes back to the queue. */
const IMMEDIATE_RENTAL_KEYS = new Set(['expectedRent', 'securityDeposit', 'availableFrom', 'negotiable']);

function isMaterial(patch: Record<string, any>) {
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'rental' && isPlainObject(v) && Object.keys(v).every((x) => IMMEDIATE_RENTAL_KEYS.has(x))) continue;
    return true;
  }
  return false;
}

/** After approval, a content change drops the listing back to review (offline until an admin approves again). */
export function reviewStatusAfterContentEdit(status: string) {
  return ['published', 'paused', 'rented'].includes(status) ? 'submitted' : status;
}
const statusAfterEdit = (row: ListingRow, material: boolean) => (material ? reviewStatusAfterContentEdit(row.status) : row.status);

/** A change can name the version it was made on. If anything happened to the listing since, the newer change wins. */
function assertStillAt(row: ListingRow, revision?: string) {
  if (revision && row.updated_at !== revision) throw new HttpError(409, 'conflict', 'This home was changed somewhere else in the meantime, so we left it as it is now. Look at it and try again.');
}

export async function updateListing(env: Env, actor: Actor, id: string, raw: unknown, revision?: string) {
  const row = await editableRow(env, actor, id);
  assertStillAt(row, revision);
  if (row.status === 'archived') throw new HttpError(409, 'archived', 'Archived listings cannot be edited');
  const parsed = ListingPatch.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, 'invalid_input', 'Invalid changes', parsed.error.issues);
  const patch = parsed.data as Record<string, any>;
  if (Object.keys(patch).length === 0) throw new HttpError(400, 'invalid_input', 'No changes given');
  const { nextData, nextPriv } = splitInput(patch, row);
  const cols = columnsFrom(row, nextData);
  const status = statusAfterEdit(row, isMaterial(patch));
  const t = now();
  // Conditional on the status we read: if a concurrent edit changed it (say, sent the listing back to review),
  // this write must not put it back to the stale value.
  const res = await env.DB.prepare(
    `UPDATE listings SET title = ?, summary = ?, category = ?, city = ?, locality = ?, society = ?, bedrooms = ?, rent = ?, furnishing = ?,
       data = ?, private = ?, status = ?, submitted_at = ?, updated_at = ? WHERE id = ? AND status = ? AND updated_at = COALESCE(?, updated_at)`,
  )
    .bind(
      patch.title ?? row.title,
      patch.summary !== undefined ? patch.summary : row.summary,
      patch.category ?? row.category,
      cols.city, cols.locality, cols.society, cols.bedrooms, cols.rent, cols.furnishing,
      JSON.stringify(nextData), JSON.stringify(nextPriv),
      status,
      status === 'submitted' && row.status !== 'submitted' ? t : row.submitted_at,
      t, id, row.status, revision || null,
    )
    .run();
  if (!res.meta.changes) throw new HttpError(409, 'conflict', 'The listing changed while you were editing. Reload and try again.');
  await audit(env, actor, status !== row.status ? 'edit_back_to_review' : 'edit', id, { fields: Object.keys(patch) });
  return { ...(await getOwnerListing(env, actor, id)), updatedAt: t }; // this change's own version, so an undo cannot reach past it
}

export async function submitListing(env: Env, actor: Actor, id: string) {
  const row = await editableRow(env, actor, id);
  // Drafts and rejected listings, plus paused/rented ones that were never approved (e.g. imported): they enter review without going public first.
  const reviewable = ['draft', 'rejected'].includes(row.status) || (['paused', 'rented'].includes(row.status) && !row.published_at);
  if (!reviewable) throw new HttpError(409, 'bad_state', `A ${row.status} listing cannot be submitted`);
  const missing = missingForSubmit(row, await photosFor(env, id));
  if (missing.length) throw new HttpError(400, 'incomplete', 'Listing is incomplete', { missing });
  const t = now();
  await env.DB.prepare("UPDATE listings SET status = 'submitted', submitted_at = ?, review_note = NULL, updated_at = ? WHERE id = ?").bind(t, t, id).run();
  await audit(env, actor, 'submit', id);
  return getOwnerListing(env, actor, id);
}

/** Immediate, no review: pause, mark rented, or re-open a listing that was approved before. */
export async function setAvailability(env: Env, actor: Actor, id: string, to: 'available' | 'paused' | 'rented', revision?: string) {
  const row = await editableRow(env, actor, id);
  assertStillAt(row, revision);
  if (!row.published_at || !['published', 'paused', 'rented'].includes(row.status)) {
    throw new HttpError(409, 'bad_state', 'Only an approved listing can be paused, marked rented or re-opened');
  }
  const status = to === 'available' ? 'published' : to;
  const t = now();
  // Conditional on the approved state we checked: a material edit that landed in between must keep it in review.
  const res = await env.DB.prepare(
    'UPDATE listings SET status = ?, updated_at = ?, last_confirmed_at = CASE WHEN ? = 1 THEN ? ELSE last_confirmed_at END WHERE id = ? AND status = ? AND updated_at = COALESCE(?, updated_at) AND published_at IS NOT NULL',
  )
    .bind(status, t, to === 'available' ? 1 : 0, t, id, row.status, revision || null)
    .run();
  if (!res.meta.changes) throw new HttpError(409, 'conflict', 'The listing changed while you were editing. Reload and try again.');
  await audit(env, actor, `availability:${to}`, id);
  return { ...(await getOwnerListing(env, actor, id)), updatedAt: t };
}

export async function confirmStillAvailable(env: Env, actor: Actor, id: string) {
  const row = await editableRow(env, actor, id);
  if (row.status !== 'published') throw new HttpError(409, 'bad_state', 'Only a live listing needs confirming');
  await env.DB.prepare('UPDATE listings SET last_confirmed_at = ?, updated_at = ? WHERE id = ?').bind(now(), now(), id).run();
  await audit(env, actor, 'confirm', id);
  return getOwnerListing(env, actor, id);
}

/** Daily housekeeping: stale live listings are paused so tenants never see a flat that is probably gone. Messages nobody. */
export async function pauseStale(env: Env) {
  const cutoff = new Date(Date.now() - PAUSE_AFTER_DAYS * 86_400_000).toISOString();
  const { results } = await env.DB.prepare(
    "SELECT id, slug FROM listings WHERE status = 'published' AND COALESCE(last_confirmed_at, published_at) < ? LIMIT 200",
  )
    .bind(cutoff)
    .all<{ id: string; slug: string }>();
  const paused: string[] = [];
  for (const r of results) {
    // Recheck the cutoff: an owner may have confirmed since the SELECT.
    const res = await env.DB.prepare("UPDATE listings SET status = 'paused', updated_at = ? WHERE id = ? AND status = 'published' AND COALESCE(last_confirmed_at, published_at) < ?").bind(now(), r.id, cutoff).run();
    if (res.meta.changes) {
      paused.push(r.slug);
      await audit(env, null, 'auto_pause', r.id, { afterDays: PAUSE_AFTER_DAYS });
    }
  }
  return paused;
}

export async function archiveListing(env: Env, actor: Actor, id: string) {
  await editableRow(env, actor, id);
  await env.DB.prepare("UPDATE listings SET status = 'archived', updated_at = ? WHERE id = ?").bind(now(), id).run();
  await audit(env, actor, 'archive', id);
  return { ok: true };
}

// ---------- review (web admin only) ----------

export async function reviewQueue(env: Env, actor: Actor) {
  assertHumanAdmin(actor);
  const { results } = await env.DB.prepare(
    "SELECT l.*, u.email AS owner_email FROM listings l JOIN users u ON u.id = l.owner_id WHERE l.status = 'submitted' ORDER BY l.submitted_at LIMIT 50",
  ).all<ListingRow & { owner_email: string }>();
  const out = [];
  for (const r of results) out.push({ ownerEmail: r.owner_email, ...ownerView(r, await photosFor(env, r.id)) });
  return out;
}

/** `revision` is the updatedAt the admin was looking at. If the owner changed anything since, approval is refused:
 *  an admin approves exactly what they saw, never a newer version. */
export async function approveListing(env: Env, actor: Actor, id: string, revision: string) {
  assertHumanAdmin(actor);
  if (!revision) throw new HttpError(400, 'invalid_input', 'revision is required');
  const row = await rowById(env, id);
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  if (row.status !== 'submitted') throw new HttpError(409, 'bad_state', `Only a submitted listing can be approved (this one is ${row.status})`);
  const t = now();
  // One atomic batch: the publish and its audit row land together or not at all (changes() is the row count of the UPDATE just before).
  const [res] = await env.DB.batch([
    env.DB.prepare(
      "UPDATE listings SET status = 'published', published_at = COALESCE(published_at, ?), last_confirmed_at = ?, review_note = NULL, updated_at = ? WHERE id = ? AND status = 'submitted' AND updated_at = ?",
    ).bind(t, t, t, id, revision),
    env.DB.prepare("INSERT INTO audit (at, actor_id, via, action, listing_id, detail) SELECT ?, ?, ?, 'approve', ?, NULL WHERE changes() > 0").bind(t, actor.id, actor.via, id),
  ]);
  if (!res.meta.changes) throw new HttpError(409, 'changed', 'The owner changed this listing after you opened it. Reload the queue and review the new version.');
  return ownerView((await rowById(env, id))!, await photosFor(env, id));
}

export async function rejectListing(env: Env, actor: Actor, id: string, note: string) {
  assertHumanAdmin(actor);
  if (!note.trim()) throw new HttpError(400, 'invalid_input', 'Say what needs fixing');
  const row = await rowById(env, id);
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  if (row.status !== 'submitted') throw new HttpError(409, 'bad_state', `Only a submitted listing can be rejected (this one is ${row.status})`);
  await env.DB.prepare("UPDATE listings SET status = 'rejected', review_note = ?, updated_at = ? WHERE id = ?").bind(note.slice(0, 1000), now(), id).run();
  await audit(env, actor, 'reject', id, { note });
  return ownerView((await rowById(env, id))!, await photosFor(env, id));
}

// ---------- rent suggestion ----------

const quantile = (sorted: number[], q: number) => {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo));
};

/** Comparables from EML's own listings only (live and rented). No scraping; says so when evidence is thin. */
export async function suggestRent(env: Env, q: { city: string; bedrooms: number; locality?: string; furnishing?: string }) {
  const { results } = await env.DB.prepare(
    "SELECT slug, title, locality, furnishing, rent, status FROM listings WHERE status IN ('published','rented') AND rent > 0 AND city = ? COLLATE NOCASE AND bedrooms = ? ORDER BY updated_at DESC LIMIT 100",
  )
    .bind(q.city, q.bedrooms)
    .all<{ slug: string; title: string; locality: string | null; furnishing: string | null; rent: number; status: string }>();
  let pool = results;
  const norm = (s?: string | null) => (s ?? '').toLowerCase();
  const sameLocality = q.locality ? pool.filter((r) => norm(r.locality) === norm(q.locality)) : [];
  if (sameLocality.length >= 3) pool = sameLocality;
  const sameFurnishing = q.furnishing ? pool.filter((r) => r.furnishing === q.furnishing) : [];
  if (sameFurnishing.length >= 3) pool = sameFurnishing;
  const rents = pool.map((r) => r.rent).sort((a, b) => a - b);
  if (!rents.length) {
    return { count: 0, confidence: 'none', note: 'No comparable EML listings yet. Check live listings on 99acres, MagicBricks, NoBroker and Housing.com for the same society and BHK, and cite them.', comparables: [] };
  }
  return {
    count: rents.length,
    low: quantile(rents, 0.25),
    median: quantile(rents, 0.5),
    high: quantile(rents, 0.75),
    confidence: rents.length >= 5 ? 'medium' : 'low',
    basis: `EML listings in ${q.city}, ${q.bedrooms} BHK${sameLocality.length >= 3 ? `, ${q.locality}` : ''}${sameFurnishing.length >= 3 ? `, ${q.furnishing}` : ''} (live and already rented). Not a market survey: confirm against portal listings before pricing.`,
    comparables: pool.slice(0, 5).map((r) => ({ slug: r.slug, title: r.title, locality: r.locality, furnishing: r.furnishing, rent: r.rent, status: r.status })),
  };
}
