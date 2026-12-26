import { type Actor, type Env, HttpError } from '../env';
import { assertCanEdit, canEdit } from '../permissions';
import { now, uuid } from '../util';
import { audit } from './audit';
import { APPROVED, touch } from './edits';
import { MAX_PHOTOS, MAX_PHOTO_BYTES, type ListingRow, type PhotoRow } from './listings';

/** Real image bytes only: check the magic number, not the client's claim. */
export function sniffImage(b: Uint8Array): string | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

/** On an approved home a photo change waits for an admin, like any other edit: the photo is marked, and tenants keep what they had. */
const HOME_APPROVED = `EXISTS (SELECT 1 FROM listings WHERE id = ?2 AND ${APPROVED})`;

/** KV allows 1,000 writes a day on the free plan, shared with the other apps in the account: cap uploads per owner and overall. */
export const MAX_UPLOADS_PER_OWNER_PER_DAY = 100;
export const MAX_UPLOADS_PER_DAY = 600;
/** Photos of homes, papers and proofs share the limit, because they share the storage. */
const UPLOAD = "action IN ('add_photo', 'rental:add_paper', 'rental:add_proof')";

/**
 * Reserve one upload before the KV write. The audit row is the reservation, inserted only if both daily counts are under
 * their caps, in one statement, so two simultaneous uploads cannot both take the last slot. A failed write keeps its
 * reservation (the cap errs on the safe side).
 */
export async function reserveUpload(env: Env, actor: Actor, action: 'add_photo' | 'rental:add_paper' | 'rental:add_proof', listingId: string, detail: Record<string, unknown>) {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const ownerCap = actor.role === 'admin' ? MAX_UPLOADS_PER_DAY : MAX_UPLOADS_PER_OWNER_PER_DAY;
  const res = await env.DB.prepare(
    `INSERT INTO audit (at, actor_id, via, action, listing_id, detail)
     SELECT ?1, ?2, ?3, ?9, ?4, ?5
     WHERE (SELECT COUNT(*) FROM audit WHERE ${UPLOAD} AND at > ?6) < ?7
       AND (SELECT COUNT(*) FROM audit WHERE ${UPLOAD} AND actor_id = ?2 AND at > ?6) < ?8`,
  )
    .bind(now(), actor.id, actor.via, listingId, JSON.stringify(detail), since, MAX_UPLOADS_PER_DAY, ownerCap, action)
    .run();
  if (res.meta.changes) return;
  const total = await env.DB.prepare(`SELECT COUNT(*) AS n FROM audit WHERE ${UPLOAD} AND at > ?`).bind(since).first<{ n: number }>();
  if ((total?.n ?? 0) >= MAX_UPLOADS_PER_DAY) throw new HttpError(429, 'quota', 'Uploads are paused for today (free-plan storage limit). Try again tomorrow.');
  throw new HttpError(429, 'quota', `Limit of ${MAX_UPLOADS_PER_OWNER_PER_DAY} uploads a day`);
}

/** The upload did not end up as a photo. Its reservation still counts for the day; the mark keeps it out of the history. */
async function dropUpload(env: Env, key: string, photoId: string) {
  await env.MEDIA.delete(key);
  await env.DB.prepare("UPDATE audit SET detail = json_set(detail, '$.failed', json('true')) WHERE action = 'add_photo' AND json_extract(detail, '$.photoId') = ?").bind(photoId).run();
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
  const id = uuid();
  await reserveUpload(env, actor, 'add_photo', listingId, { photoId: id, bytes: bytes.length });
  const key = `media/${listingId}/${id}`;
  let res: D1Result[];
  try {
    await env.MEDIA.put(key, bytes);
    // The cap and the position are decided inside the INSERT, so two uploads racing for the last slot cannot both win.
    res = await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO photos (id, listing_id, position, room, alt, content_type, bytes, created_at, pending)
         SELECT ?1, ?2, (SELECT COALESCE(MAX(position), -1) + 1 FROM photos WHERE listing_id = ?2), ?3, ?4, ?5, ?6, ?7, CASE WHEN ${HOME_APPROVED} THEN 'add' END
         WHERE (SELECT COUNT(*) FROM photos WHERE listing_id = ?2 AND pending IS NOT 'remove') < ?8 AND EXISTS (SELECT 1 FROM listings WHERE id = ?2 AND status != 'archived')`,
      ).bind(id, listingId, meta.room?.slice(0, 40) ?? null, meta.alt?.slice(0, 200) ?? null, type, bytes.length, now(), MAX_PHOTOS),
      touch(env, listingId, now()),
    ]);
  } catch (e) {
    await dropUpload(env, key, id); // no photo row: do not leave the bytes behind
    throw e;
  }
  if (!res[0].meta.changes) {
    await dropUpload(env, key, id);
    throw new HttpError(429, 'quota', `Limit of ${MAX_PHOTOS} photos per listing`);
  }
  const after = await env.DB.prepare('SELECT status, edit_state FROM listings WHERE id = ?').bind(listingId).first<Pick<ListingRow, 'status' | 'edit_state'>>();
  return { id, url: `/media/${listingId}/${id}`, room: meta.room ?? null, alt: meta.alt ?? null, listingStatus: after?.status ?? row.status, edit: after?.edit_state ?? null };
}

export async function deletePhoto(env: Env, actor: Actor, listingId: string, photoId: string) {
  const row = await env.DB.prepare('SELECT * FROM listings WHERE id = ?').bind(listingId).first<ListingRow>();
  if (!row) throw new HttpError(404, 'not_found', 'Listing not found');
  assertCanEdit(actor, row.owner_id);
  const p = await env.DB.prepare("SELECT 1 AS x FROM photos WHERE id = ? AND listing_id = ? AND pending IS NOT 'remove'").bind(photoId, listingId).first();
  if (!p) throw new HttpError(404, 'not_found', 'Photo not found');
  // A photo tenants can see is only marked. One they never saw goes at once, bytes included.
  const [gone] = await env.DB.batch([
    env.DB.prepare(`DELETE FROM photos WHERE id = ?1 AND listing_id = ?2 AND (pending = 'add' OR NOT ${HOME_APPROVED}) RETURNING id`).bind(photoId, listingId),
    env.DB.prepare(`UPDATE photos SET pending = 'remove' WHERE id = ?1 AND listing_id = ?2 AND pending IS NULL AND ${HOME_APPROVED}`).bind(photoId, listingId),
    touch(env, listingId, now(), false),
  ]);
  if (gone.results.length) await env.MEDIA.delete(`media/${listingId}/${photoId}`);
  await audit(env, actor, 'delete_photo', listingId, { photoId });
  return { ok: true };
}

/** Bytes for /media/<listing>/<photo>. Public only once the listing is live and the photo approved; owners and admins see the rest. */
export async function readPhoto(env: Env, actor: Actor | null, listingId: string, photoId: string) {
  const r = await env.DB.prepare(
    'SELECT p.content_type, p.pending, l.status, l.owner_id FROM photos p JOIN listings l ON l.id = p.listing_id WHERE p.id = ? AND p.listing_id = ?',
  )
    .bind(photoId, listingId)
    .first<Pick<PhotoRow, 'content_type' | 'pending'> & { status: string; owner_id: string }>();
  if (!r) return null;
  const isPublic = r.status === 'published' && r.pending !== 'add';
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
  // On a photo tenants can see, the new words wait in pending_*. Going back to the live words clears them.
  const waits = `(pending IS NULL AND ${HOME_APPROVED})`;
  const put = (col: string, arg: string) =>
    `${col} = CASE WHEN ${waits} THEN ${col} ELSE COALESCE(${arg}, ${col}) END, pending_${col} = CASE WHEN ${waits} AND ${arg} IS NOT NULL THEN NULLIF(${arg}, ${col}) ELSE pending_${col} END`;
  const [r] = await env.DB.batch([
    env.DB.prepare(`UPDATE photos SET ${put('room', '?3')}, ${put('alt', '?4')} WHERE id = ?1 AND listing_id = ?2 AND pending IS NOT 'remove'`).bind(photoId, listingId, meta.room?.slice(0, 40) ?? null, meta.alt?.slice(0, 200) ?? null),
    touch(env, listingId, now()), // runs only if the photo row above changed
  ]);
  if (!r.meta.changes) throw new HttpError(404, 'not_found', 'Photo not found');
  await audit(env, actor, 'edit_photo', listingId, { photoId });
  return { ok: true };
}
