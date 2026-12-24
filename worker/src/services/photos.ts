import { type Actor, type Env, HttpError } from '../env';
import { assertCanEdit, canEdit } from '../permissions';
import { now, uuid } from '../util';
import { audit } from './audit';
import { MAX_PHOTOS, MAX_PHOTO_BYTES, type ListingRow, type PhotoRow, reviewStatusAfterContentEdit } from './listings';

/** Real image bytes only: check the magic number, not the client's claim. */
export function sniffImage(b: Uint8Array): string | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

/** Any photo change is a content change: approved listings go back to review, and updated_at moves so a stale approval fails. */
function touch(env: Env, row: ListingRow) {
  const t = now();
  const status = reviewStatusAfterContentEdit(row.status);
  return env.DB.prepare('UPDATE listings SET status = ?, submitted_at = CASE WHEN ? != status THEN ? ELSE submitted_at END, updated_at = ? WHERE id = ?').bind(status, status, t, t, row.id);
}

/** KV allows 1,000 writes a day on the free plan, shared with the other apps in the account: cap uploads per owner and overall. */
export const MAX_UPLOADS_PER_OWNER_PER_DAY = 100;
export const MAX_UPLOADS_PER_DAY = 600;

/**
 * Reserve one upload before the KV write. The audit row is the reservation, inserted only if both daily counts are under
 * their caps, in one statement, so two simultaneous uploads cannot both take the last slot. A failed write keeps its
 * reservation (the cap errs on the safe side).
 */
async function reserveUpload(env: Env, actor: Actor, listingId: string, photoId: string, bytes: number) {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const ownerCap = actor.role === 'admin' ? MAX_UPLOADS_PER_DAY : MAX_UPLOADS_PER_OWNER_PER_DAY;
  const res = await env.DB.prepare(
    `INSERT INTO audit (at, actor_id, via, action, listing_id, detail)
     SELECT ?1, ?2, ?3, 'add_photo', ?4, ?5
     WHERE (SELECT COUNT(*) FROM audit WHERE action = 'add_photo' AND at > ?6) < ?7
       AND (SELECT COUNT(*) FROM audit WHERE action = 'add_photo' AND actor_id = ?2 AND at > ?6) < ?8`,
  )
    .bind(now(), actor.id, actor.via, listingId, JSON.stringify({ photoId, bytes }), since, MAX_UPLOADS_PER_DAY, ownerCap)
    .run();
  if (res.meta.changes) return;
  const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM audit WHERE action = 'add_photo' AND at > ?").bind(since).first<{ n: number }>();
  if ((total?.n ?? 0) >= MAX_UPLOADS_PER_DAY) throw new HttpError(429, 'quota', 'Photo uploads are paused for today (free-plan storage limit). Try again tomorrow.');
  throw new HttpError(429, 'quota', `Limit of ${MAX_UPLOADS_PER_OWNER_PER_DAY} photo uploads a day`);
}

/** Photos live in Workers KV for now (no card needed). Move to R2 later with a copy job; only this file changes. */
export async function addPhoto(env: Env, actor: Actor, listingId: string, bytes: Uint8Array, meta: { room?: string | null; alt?: string | null }) {
  const row = await env.DB.prepare('SELECT * FROM listings WHERE id = ?').bind(listingId).first<ListingRow>();
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  assertCanEdit(actor, row.owner_id);
  if (row.status === 'archived') throw new HttpError(409, 'archived', 'Archived listings cannot be edited');
  if (bytes.length === 0) throw new HttpError(400, 'invalid_input', 'Empty image');
  if (bytes.length > MAX_PHOTO_BYTES) throw new HttpError(413, 'too_large', `Image over ${MAX_PHOTO_BYTES / 1024 / 1024} MB: shrink it first (the web app does this for you)`);
  const type = sniffImage(bytes);
  if (!type) throw new HttpError(400, 'invalid_input', 'Only JPEG, PNG or WebP images');
  const n = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(position), -1) AS maxp FROM photos WHERE listing_id = ?').bind(listingId).first<{ n: number; maxp: number }>();
  if ((n?.n ?? 0) >= MAX_PHOTOS) throw new HttpError(429, 'quota', `Limit of ${MAX_PHOTOS} photos per listing`);
  const id = uuid();
  await reserveUpload(env, actor, listingId, id, bytes.length);
  await env.MEDIA.put(`media/${listingId}/${id}`, bytes);
  const t = now();
  const status = reviewStatusAfterContentEdit(row.status); // new content: review again
  await env.DB.batch([
    env.DB.prepare('INSERT INTO photos (id, listing_id, position, room, alt, content_type, bytes, created_at) VALUES (?,?,?,?,?,?,?,?)').bind(
      id, listingId, (n?.maxp ?? -1) + 1, meta.room?.slice(0, 40) ?? null, meta.alt?.slice(0, 200) ?? null, type, bytes.length, t,
    ),
    env.DB.prepare('UPDATE listings SET status = ?, submitted_at = CASE WHEN ? != status THEN ? ELSE submitted_at END, updated_at = ? WHERE id = ?').bind(status, status, t, t, listingId),
  ]);
  return { id, url: `/media/${listingId}/${id}`, room: meta.room ?? null, alt: meta.alt ?? null, listingStatus: status };
}

export async function deletePhoto(env: Env, actor: Actor, listingId: string, photoId: string) {
  const row = await env.DB.prepare('SELECT * FROM listings WHERE id = ?').bind(listingId).first<ListingRow>();
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  assertCanEdit(actor, row.owner_id);
  const p = await env.DB.prepare('SELECT id FROM photos WHERE id = ? AND listing_id = ?').bind(photoId, listingId).first();
  if (!p) throw new HttpError(404, 'not_found', 'Photo not found');
  await env.DB.batch([env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(photoId), touch(env, row)]);
  await env.MEDIA.delete(`media/${listingId}/${photoId}`);
  await audit(env, actor, 'delete_photo', listingId, { photoId });
  return { ok: true };
}

/** Bytes for /media/<listing>/<photo>. Public only once the listing is live; owners and admins see their drafts. */
export async function readPhoto(env: Env, actor: Actor | null, listingId: string, photoId: string) {
  const r = await env.DB.prepare(
    'SELECT p.content_type, l.status, l.owner_id FROM photos p JOIN listings l ON l.id = p.listing_id WHERE p.id = ? AND p.listing_id = ?',
  )
    .bind(photoId, listingId)
    .first<Pick<PhotoRow, 'content_type'> & { status: string; owner_id: string }>();
  if (!r) return null;
  const isPublic = r.status === 'published';
  if (!isPublic && !(actor && canEdit(actor, r.owner_id))) return null;
  const body = await env.MEDIA.get(`media/${listingId}/${photoId}`, 'arrayBuffer');
  if (!body) return null;
  return { body, contentType: r.content_type, isPublic };
}

/** Room tag and alt text are public text, so they count as a content change too. */
export async function updatePhoto(env: Env, actor: Actor, listingId: string, photoId: string, meta: { room?: string | null; alt?: string | null }) {
  const row = await env.DB.prepare('SELECT * FROM listings WHERE id = ?').bind(listingId).first<ListingRow>();
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  assertCanEdit(actor, row.owner_id);
  const [r] = await env.DB.batch([
    env.DB.prepare('UPDATE photos SET room = COALESCE(?, room), alt = COALESCE(?, alt) WHERE id = ? AND listing_id = ?').bind(meta.room?.slice(0, 40) ?? null, meta.alt?.slice(0, 200) ?? null, photoId, listingId),
    // Only when the photo row really changed: an unknown photo id must not push a live listing back to review.
    (() => {
      const t = now();
      const status = reviewStatusAfterContentEdit(row.status);
      return env.DB.prepare('UPDATE listings SET status = ?, submitted_at = CASE WHEN ? != status THEN ? ELSE submitted_at END, updated_at = ? WHERE id = ? AND changes() > 0').bind(status, status, t, t, row.id);
    })(),
  ]);
  if (!r.meta.changes) throw new HttpError(404, 'not_found', 'Photo not found');
  return { ok: true };
}
