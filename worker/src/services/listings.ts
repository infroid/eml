import { type Actor, type Env, HttpError } from '../env';
import { assertAdmin, assertCanEdit, assertHumanAdmin, canSeePrivate } from '../permissions';
import { CreateListing, ListingPatch, type Search, WebCreateListing, WebListingPatch } from '../schemas';
import { likeAny, mergeData, now, slugify, uuid } from '../util';
import { audit } from './audit';
import { checkText } from './checks';
import { type Content, LAY_OVER, deleteBytes, editJson, isApproved, livePhotos, parse, settlePhotos, touch, workingPhotos, workingRow } from './edits';
import { stayIn } from './exit';
import { plusDays } from './leave';
import { shownPlace } from './map';

export const MAX_PHOTOS = 25;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_ACTIVE_LISTINGS_PER_OWNER = 10;
export const MIN_PHOTOS_TO_SUBMIT = 3;
export const CONFIRM_EVERY_DAYS = 30;

export interface ListingRow {
  id: string;
  owner_id: string;
  slug: string;
  status: string;
  category: string;
  city: string | null;
  locality: string | null;
  society: string | null;
  pincode: string | null;
  /** The place anyone may see (services/map.ts). The owner's own pin is in `data`. */
  lat: number | null;
  lng: number | null;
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
  /** The owner's changed version of an approved home (services/edits.ts). */
  edit: string | null;
  edit_state: 'waiting' | 'sent_back' | null;
}

export interface PhotoRow {
  id: string;
  listing_id: string;
  position: number;
  room: string | null;
  alt: string | null;
  content_type: string;
  bytes: number;
  pending: 'add' | 'remove' | null;
  pending_room: string | null;
  pending_alt: string | null;
}

const photoUrl = (p: PhotoRow) => `/media/${p.listing_id}/${p.id}`;
const daysSince = (iso: string | null) => (iso ? (Date.now() - Date.parse(iso)) / 86_400_000 : Infinity);

// ---------- views ----------

/** What anyone on the internet may see. A whitelist: new fields stay hidden until added here. Give it the live photos. */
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
      pincode: row.pincode,
      mapsUrl: d.location?.pin?.about ? null : (d.location?.mapsUrl ?? null), // a link could give away what the area hides
      pin: row.lat != null && row.lng != null ? { lat: row.lat, lng: row.lng, about: !!d.location?.pin?.about } : null,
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

/** The home as its owner last left it, an edit that still waits included. */
export function ownerView(stored: ListingRow, allPhotos: PhotoRow[]) {
  const row = workingRow(stored);
  const photos = workingPhotos(allPhotos);
  const d = parse(row.data);
  const priv = parse(row.private);
  return {
    id: row.id,
    slug: row.slug,
    status: row.status,
    edit: row.edit_state,
    reviewNote: row.review_note,
    title: row.title,
    summary: row.summary,
    description: d.description ?? null,
    category: row.category,
    highlights: d.highlights ?? [],
    location: { ...(d.location ?? {}), city: row.city, locality: row.locality, society: row.society, pincode: row.pincode },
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
    ['location.pincode', row.pincode],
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
export async function editableRow(env: Env, actor: Actor, id: string) {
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
  return publicView(row, livePhotos(await photosFor(env, row.id)));
}

/** The public page as it would look with the owner's latest version, for the owner or an admin. Anyone else gets a 404. */
export async function getPreview(env: Env, actor: Actor, slugOrId: string) {
  const row = await env.DB.prepare('SELECT * FROM listings WHERE slug = ?1 OR id = ?1').bind(slugOrId).first<ListingRow>();
  if (!row || !canSeePrivate(actor, row.owner_id)) throw new HttpError(404, 'not_found', 'Listing not found');
  return { listing: publicView(workingRow(row), workingPhotos(await photosFor(env, row.id))), status: row.status, edited: !!row.edit_state };
}

/** Own listing (any status) or a published one: used by get_home so one tool serves both. */
export async function getListingForActor(env: Env, actor: Actor | null, slugOrId: string) {
  const row = await env.DB.prepare('SELECT * FROM listings WHERE slug = ?1 OR id = ?1').bind(slugOrId).first<ListingRow>();
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  const photos = await photosFor(env, row.id);
  if (actor && canSeePrivate(actor, row.owner_id)) return { scope: 'owner' as const, listing: ownerView(row, photos) };
  if (row.status !== 'published') throw new HttpError(404, 'not_found', 'Listing not found');
  return { scope: 'public' as const, listing: publicView(row, livePhotos(photos)) };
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
const ORDER: Record<Search['sort'], string> = {
  new: '', rent: `${MONTHLY} ASC NULLS LAST, `, size: `${CARPET} DESC NULLS LAST, `, space: `CAST(${CARPET} AS REAL) / NULLIF(${MONTHLY}, 0) DESC NULLS LAST, `,
  ready: "MAX(json_extract(l.data, '$.rental.availableFrom'), date('now')) ASC NULLS LAST, ", // a day gone by means ready now
  az: ['city', 'locality', 'society'].map((c) => `l.${c} COLLATE NOCASE ASC NULLS LAST, `).join(''),
};

/** The WHERE of a search: live homes that fit. */
function fitting(f: Search) {
  const where = ["l.status = 'published'"];
  const args: unknown[] = [];
  const add = (sql: string, v: unknown) => (where.push(sql), args.push(v));
  if (f.city) add('l.city = ? COLLATE NOCASE', f.city);
  if (f.category) add('l.category = ?', f.category);
  if (f.bedrooms !== undefined) add('l.bedrooms = ?', f.bedrooms);
  if (f.furnishing) add('l.furnishing = ?', f.furnishing);
  if (f.min_rent !== undefined) add(`${MONTHLY} >= ?`, f.min_rent);
  if (f.max_rent !== undefined) add(`${MONTHLY} <= ?`, f.max_rent);
  if (f.box) {
    where.push('l.lat BETWEEN ? AND ? AND l.lng BETWEEN ? AND ?');
    args.push(f.box[0], f.box[2], f.box[1], f.box[3]);
  }
  const find = likeAny(['l.title', 'l.society', 'l.locality'], f.q);
  where.push(find.sql);
  args.push(...find.args);
  return { where: where.join(' AND '), args };
}

const CARD = `l.slug, l.title, l.summary, l.city, l.locality, l.society, l.category, l.bedrooms, l.rent, l.furnishing, l.published_at,
      ${CARPET} AS carpet, json_extract(l.data, '$.unit.superBuiltUpAreaSqft') AS built, ${MONTHLY} AS monthly, json_extract(l.data, '$.rental.availableFrom') AS available_from,
      l.id AS id, (SELECT id FROM photos p WHERE p.listing_id = l.id AND p.pending IS NOT 'add' ORDER BY position, created_at LIMIT 1) AS cover`;
const cardOf = (r: any) => ({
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
});

export async function searchPublic(env: Env, f: Search) {
  const { where, args } = fitting(f);
  const pageSize = 20;
  const { results } = await env.DB.prepare(`SELECT ${CARD} FROM listings l WHERE ${where} ORDER BY ${ORDER[f.sort]}l.published_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, pageSize + 1, (f.page - 1) * pageSize)
    .all<any>();
  const more = results.length > pageSize;
  return {
    page: f.page,
    hasMore: more,
    results: results.slice(0, pageSize).map(cardOf),
  };
}

export const MAX_ON_MAP = 100;
/** The same search for the map: every home with a place, up to a hundred, and how many fit but have none. */
export async function searchOnMap(env: Env, f: Search) {
  const { where, args } = fitting(f);
  const [homes, count] = await env.DB.batch<any>([
    env.DB.prepare(`SELECT ${CARD}, l.lat, l.lng, json_extract(l.data, '$.location.pin.about') AS about FROM listings l WHERE ${where} AND l.lat IS NOT NULL ORDER BY ${ORDER[f.sort]}l.published_at DESC LIMIT ?`).bind(...args, MAX_ON_MAP + 1),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM listings l WHERE ${where} AND l.lat IS NULL`).bind(...args),
  ]);
  return {
    hasMore: homes.results.length > MAX_ON_MAP,
    unplaced: count.results[0].n as number,
    results: homes.results.slice(0, MAX_ON_MAP).map((r) => ({ ...cardOf(r), pin: { lat: r.lat, lng: r.lng, about: !!r.about } })),
  };
}

/** Every city with a live home, for the city choice on /browse. */
export async function liveCities(env: Env): Promise<string[]> {
  const { results } = await env.DB.prepare("SELECT DISTINCT city FROM listings WHERE status = 'published' AND city IS NOT NULL ORDER BY city").all<{ city: string }>();
  return results.map((r) => r.city);
}

// ---------- writes ----------

const OWNER_ACTIVE = '(SELECT disabled FROM users WHERE id = listings.owner_id) = 0';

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
    pincode: pick(data.location, 'pincode', row.pincode),
    ...shownPlace(data.location?.pin),
    bedrooms: pick(data.unit, 'bedrooms', row.bedrooms),
    rent: pick(data.rental, 'expectedRent', row.rent),
    furnishing: pick(data.unit, 'furnishing', row.furnishing),
  };
}

export async function createListing(env: Env, actor: Actor, raw: unknown) {
  const parsed = (actor.via === 'mcp' ? CreateListing : WebCreateListing).safeParse(raw);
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
    `INSERT INTO listings (id, owner_id, slug, status, category, city, locality, society, pincode, lat, lng, bedrooms, rent, furnishing, title, summary, data, private, created_at, updated_at)
     VALUES (?,?,?,'draft',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  )
    .bind(id, actor.id, slug, input.category ?? 'residential', cols.city, cols.locality, cols.society, cols.pincode, cols.lat, cols.lng, cols.bedrooms, cols.rent, cols.furnishing, input.title, input.summary ?? null, JSON.stringify(nextData), JSON.stringify(nextPriv), t, t)
    .run();
  await audit(env, actor, 'create', id);
  return getOwnerListing(env, actor, id);
}

/** These change on an approved home at once. Everything else waits until an admin has read it. */
const AT_ONCE = new Set(['expectedRent', 'securityDeposit', 'availableFrom', 'negotiable']);
function atOnce(patch: Record<string, any>, row: ListingRow) {
  const out: Record<string, any> = {};
  const rental = Object.entries(patch.rental ?? {}).filter(([k]) => AT_ONCE.has(k));
  if (rental.length) out.rental = Object.fromEntries(rental);
  if (patch.contact?.publishPhone === false) out.contact = { publishPhone: false }; // a number the owner takes back is gone now, not after a review
  // So is a place: taken off the map, or shown only as an area from now on.
  const pin = patch.location?.pin, shown = parse(row.data).location?.pin;
  if (shown && pin === null) out.location = { pin: null };
  else if (shown && pin?.about) out.location = { pin: { ...shown, about: true } };
  return out;
}

/** The content of a home with a change made to it. */
function changed(row: ListingRow, patch: Record<string, any>): Content {
  const { nextData, nextPriv } = splitInput(patch, row);
  return {
    title: patch.title ?? row.title,
    summary: patch.summary !== undefined ? patch.summary : row.summary,
    category: patch.category ?? row.category,
    ...columnsFrom(row, nextData),
    data: JSON.stringify(nextData),
    private: JSON.stringify(nextPriv),
  };
}

/** A change can name the version it was made on. If anything happened to the listing since, the newer change wins. */
function assertStillAt(row: ListingRow, revision?: string) {
  if (revision && row.updated_at !== revision) throw new HttpError(409, 'conflict', 'This home was changed somewhere else in the meantime, so we left it as it is now. Look at it and try again.');
}

/** Now, but always later than the version being changed: two changes never share a version. */
const after = (version: string) => (now() > version ? now() : new Date(Date.parse(version) + 1).toISOString());

/** Saves a change made on the row as it was read; false when something else was saved in between. */
async function saveChange(env: Env, row: ListingRow, patch: Record<string, any>, at: string) {
  const approved = isApproved(row);
  const live = changed(row, approved ? atOnce(patch, row) : patch);
  const next = approved ? editJson(changed(workingRow(row), patch)) : null;
  const [res] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE listings SET title = ?, summary = ?, category = ?, city = ?, locality = ?, society = ?, pincode = ?, lat = ?, lng = ?, bedrooms = ?, rent = ?, furnishing = ?, data = ?, private = ?, edit = ?
       WHERE id = ? AND status = ? AND updated_at = ?`,
    ).bind(live.title, live.summary, live.category, live.city, live.locality, live.society, live.pincode, live.lat, live.lng, live.bedrooms, live.rent, live.furnishing, live.data, live.private, next === editJson(live) ? null : next, row.id, row.status, row.updated_at),
    touch(env, row.id, at),
  ]);
  return res.meta.changes > 0;
}

export async function updateListing(env: Env, actor: Actor, id: string, raw: unknown, revision?: string) {
  for (let tries = 1; ; tries++) {
    const row = await editableRow(env, actor, id);
    assertStillAt(row, revision);
    if (row.status === 'archived') throw new HttpError(409, 'archived', 'Archived listings cannot be edited');
    const parsed = (actor.via === 'mcp' ? ListingPatch : WebListingPatch).safeParse(raw);
    if (!parsed.success) throw new HttpError(400, 'invalid_input', 'Invalid changes', parsed.error.issues);
    const patch = parsed.data as Record<string, any>;
    if (Object.keys(patch).length === 0) throw new HttpError(400, 'invalid_input', 'No changes given');
    const t = after(row.updated_at);
    if (await saveChange(env, row, patch, t)) {
      const saved = await getOwnerListing(env, actor, id);
      await audit(env, actor, saved.edit ? 'edit_waits' : 'edit', id, { fields: Object.keys(patch) });
      return { ...saved, updatedAt: t }; // this change's own version, so an undo cannot reach past it
    }
    // Somebody else (or the same person's assistant) saved in between: make this change on top of theirs.
    if (revision || tries === 4) throw new HttpError(409, 'conflict', 'The listing changed while you were editing. Reload and try again.');
  }
}

/** Forget a waiting edit: the home is again what tenants see. */
export async function discardEdit(env: Env, actor: Actor, id: string) {
  const row = await editableRow(env, actor, id);
  const t = now();
  const [res, gone] = await env.DB.batch([
    env.DB.prepare('UPDATE listings SET edit = NULL, edit_state = NULL, review_note = NULL, updated_at = ? WHERE id = ? AND edit_state IS NOT NULL').bind(t, row.id),
    ...settlePhotos(env, id, false),
  ]);
  if (!res.meta.changes) throw new HttpError(409, 'bad_state', 'No change is waiting on this home');
  await deleteBytes(env, id, gone);
  await audit(env, actor, 'discard_edit', id);
  return getOwnerListing(env, actor, id);
}

export async function submitListing(env: Env, actor: Actor, id: string) {
  const row = await editableRow(env, actor, id);
  // Drafts and rejected listings, plus paused/rented ones that were never approved (e.g. imported): they enter review without going public first.
  const whole = ['draft', 'rejected'].includes(row.status) || (['paused', 'rented'].includes(row.status) && !row.published_at);
  if (!whole && row.edit_state === 'waiting') throw new HttpError(409, 'bad_state', 'This change is already with the reviewer');
  if (!whole && row.edit_state !== 'sent_back') throw new HttpError(409, 'bad_state', `A ${row.status} listing cannot be submitted`);
  const missing = missingForSubmit(workingRow(row), workingPhotos(await photosFor(env, id)));
  if (missing.length) throw new HttpError(400, 'incomplete', 'Listing is incomplete', { missing });
  const t = now();
  const res = await env.DB.prepare(`UPDATE listings SET ${whole ? "status = 'submitted'" : "edit_state = 'waiting'"}, submitted_at = ?, review_note = NULL, updated_at = ? WHERE id = ? AND status = ? AND edit_state IS ?`)
    .bind(t, t, id, row.status, row.edit_state)
    .run();
  if (!res.meta.changes) throw new HttpError(409, 'conflict', 'The listing changed in the meantime. Reload and try again.');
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
  const stay = to === 'available' ? await stayIn(env, id) : null;
  if (stay && !stay.leaving) throw new HttpError(409, 'lived_in', 'Somebody lives here by an agreement that still runs. Write down their last day under Agreements first.');
  // Conditional on the approved state we checked: a take-down that landed in between must stand. A blocked owner's home never opens.
  const res = await env.DB.prepare(
    `UPDATE listings SET status = ?1, updated_at = ?2, last_confirmed_at = CASE WHEN ?3 = 1 THEN ?2 ELSE last_confirmed_at END
     WHERE id = ?4 AND status = ?5 AND updated_at = COALESCE(?6, updated_at) AND published_at IS NOT NULL AND (?3 = 0 OR ${OWNER_ACTIVE})`,
  )
    .bind(status, t, to === 'available' ? 1 : 0, id, row.status, revision || null)
    .run();
  if (!res.meta.changes) throw new HttpError(409, 'conflict', 'The listing changed while you were editing. Reload and try again.');
  await audit(env, actor, `availability:${to}`, id);
  // While the last tenants are still there, the page says from when the home is free, and never earlier than that.
  const free = stay && plusDays(stay.last, 1);
  if (free && free > (parse(row.data).rental?.availableFrom ?? '')) return updateListing(env, actor, id, { rental: { availableFrom: free } });
  return { ...(await getOwnerListing(env, actor, id)), updatedAt: t };
}

export async function confirmStillAvailable(env: Env, actor: Actor, id: string) {
  const row = await editableRow(env, actor, id);
  if (row.status !== 'published') throw new HttpError(409, 'bad_state', 'Only a live listing needs confirming');
  await env.DB.prepare('UPDATE listings SET last_confirmed_at = ?, updated_at = ? WHERE id = ?').bind(now(), now(), id).run();
  await audit(env, actor, 'confirm', id);
  return getOwnerListing(env, actor, id);
}

export async function archiveListing(env: Env, actor: Actor, id: string) {
  await editableRow(env, actor, id);
  await env.DB.prepare("UPDATE listings SET status = 'archived', updated_at = ? WHERE id = ?").bind(now(), id).run();
  await audit(env, actor, 'archive', id);
  return { ok: true };
}

// ---------- review (web admin only) ----------

async function waitingRows(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT l.*, u.email AS owner_email FROM listings l JOIN users u ON u.id = l.owner_id
     WHERE (l.status = 'submitted' OR (l.status IN ('published','paused','rented') AND l.edit_state = 'waiting')) AND u.disabled = 0 ORDER BY l.submitted_at LIMIT 50`,
  ).all<ListingRow & { owner_email: string }>();
  return results;
}

/** The same queue for an admin's own AI: what would be public once approved, without the contact, and the checks. */
export async function waitingHomes(env: Env, actor: Actor) {
  assertAdmin(actor);
  const out = [];
  for (const r of await waitingRows(env)) {
    const all = await photosFor(env, r.id);
    const { contact: _, photos, publishedAt: __, ...home } = publicView(workingRow(r), workingPhotos(all));
    out.push({ what: r.edit_state ? 'a change to an approved home' : 'a new home', waitingSince: r.submitted_at, checks: checkText(ownerView(r, all)), ...home, photos: photos.length });
  }
  return out;
}

/** Homes to read, and edits to live homes; the oldest first. For an edit, `live` is the version tenants see meanwhile. */
export async function reviewQueue(env: Env, actor: Actor) {
  assertHumanAdmin(actor);
  const out = [];
  for (const r of await waitingRows(env)) {
    const photos = await photosFor(env, r.id);
    const view = ownerView(r, photos);
    out.push({ ownerEmail: r.owner_email, checks: checkText(view), live: r.edit_state ? ownerView({ ...r, edit: null, edit_state: null }, livePhotos(photos)) : null, ...view });
  }
  return out;
}

/** `revision` is the updatedAt the admin was looking at. If the owner changed anything since, approval is refused:
 *  an admin approves exactly what they saw, never a newer version. Approving an edit never opens a paused or let home. */
export async function approveListing(env: Env, actor: Actor, id: string, revision: string) {
  assertHumanAdmin(actor);
  if (!revision) throw new HttpError(400, 'invalid_input', 'revision is required');
  const row = await rowById(env, id);
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  const edited = isApproved(row) && row.edit_state === 'waiting';
  if (row.status !== 'submitted' && !edited) throw new HttpError(409, 'bad_state', `Only a home that waits for review can be approved (this one is ${row.status})`);
  const missing = missingForSubmit(workingRow(row), workingPhotos(await photosFor(env, id)));
  if (missing.length && row.updated_at === revision) throw new HttpError(409, 'incomplete', 'This home is not complete, so it cannot go live. Send it back with a note.', { missing });
  const t = now();
  // One atomic batch: the publish, its audit row and its photos land together or not at all (changes() is the row count of the UPDATE just before).
  const [res, , gone] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE listings SET ${LAY_OVER}, review_note = NULL, updated_at = ?1, published_at = COALESCE(published_at, ?1),
         last_confirmed_at = CASE WHEN status = 'submitted' THEN ?1 ELSE last_confirmed_at END, status = CASE WHEN status = 'submitted' THEN 'published' ELSE status END
       WHERE id = ?2 AND updated_at = ?3 AND status = ?4 AND edit_state IS ?5 AND ${OWNER_ACTIVE}`,
    ).bind(t, id, revision, row.status, row.edit_state),
    env.DB.prepare('INSERT INTO audit (at, actor_id, via, action, listing_id, detail) SELECT ?, ?, ?, ?, ?, NULL WHERE changes() > 0').bind(t, actor.id, actor.via, edited ? 'approve_edit' : 'approve', id),
    ...settlePhotos(env, id, true),
  ]);
  if (!res.meta.changes) throw new HttpError(409, 'changed', 'The owner changed this home after you opened it. Read the new version first.');
  await deleteBytes(env, id, gone);
  return ownerView((await rowById(env, id))!, await photosFor(env, id));
}

/** Sent back with a note: a new home stays off the site, and an edit leaves the live version as it is. */
export async function rejectListing(env: Env, actor: Actor, id: string, note: string) {
  assertHumanAdmin(actor);
  note = note.trim().slice(0, 1000);
  if (!note) throw new HttpError(400, 'invalid_input', 'Say what needs fixing');
  const row = await rowById(env, id);
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  const edited = isApproved(row) && row.edit_state === 'waiting';
  if (row.status !== 'submitted' && !edited) throw new HttpError(409, 'bad_state', `Only a home that waits for review can be sent back (this one is ${row.status})`);
  const res = await env.DB.prepare(`UPDATE listings SET ${edited ? "edit_state = 'sent_back'" : "status = 'rejected'"}, review_note = ?, updated_at = ? WHERE id = ? AND status = ? AND edit_state IS ?`)
    .bind(note, now(), id, row.status, row.edit_state)
    .run();
  if (!res.meta.changes) throw new HttpError(409, 'conflict', 'This home changed in the meantime. Reload the queue.');
  await audit(env, actor, edited ? 'send_back_edit' : 'reject', id, { note });
  return ownerView((await rowById(env, id))!, await photosFor(env, id));
}

// ---------- rent suggestion ----------

const quantile = (sorted: number[], q: number) => {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo));
};

/** Comparables from EML's own listings only (live and rented). No scraping; says so when evidence is thin.
 *  Anybody may ask, so a home that was never approved, and so never public, does not count. */
export async function suggestRent(env: Env, q: { city: string; bedrooms: number; locality?: string; furnishing?: string }) {
  const { results } = await env.DB.prepare(
    "SELECT slug, title, locality, furnishing, rent, status FROM listings WHERE status IN ('published','rented') AND published_at IS NOT NULL AND rent > 0 AND city = ? COLLATE NOCASE AND bedrooms = ? ORDER BY updated_at DESC LIMIT 100",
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
