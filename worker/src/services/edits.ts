// An edit to an approved home waits beside the live version. The columns of `listings` (and the photos without a mark) are
// what tenants see; the owner's changed version is in `listings.edit` and in the photo marks, until an admin approves it.
// So everything public reads the plain columns and can never show words nobody has read.
import type { Env } from '../env';
import type { ListingRow, PhotoRow } from './listings';

export const parse = (s: string | null): Record<string, any> => {
  try {
    return JSON.parse(s ?? '{}');
  } catch {
    return {};
  }
};

const COLUMNS = ['title', 'summary', 'category', 'city', 'locality', 'society', 'pincode', 'lat', 'lng', 'bedrooms', 'rent', 'furnishing', 'data', 'private'] as const;
export type Content = Pick<ListingRow, (typeof COLUMNS)[number]>;

/** An admin has read this home before: tenants see it, or would when it is opened again. */
export const isApproved = (row: Pick<ListingRow, 'status' | 'published_at'>) => !!row.published_at && ['published', 'paused', 'rented'].includes(row.status);
/** The same rule in SQL. */
export const APPROVED = "(status IN ('published','paused','rented') AND published_at IS NOT NULL)";

export const editJson = (c: Content) => JSON.stringify(Object.fromEntries(COLUMNS.map((k) => [k, k === 'data' || k === 'private' ? parse(c[k]) : c[k]])));

/** The home as its owner last left it: the live version with the waiting edit laid over it. */
export function workingRow(row: ListingRow): ListingRow {
  if (!row.edit) return row;
  const e = parse(row.edit);
  return { ...row, ...e, data: JSON.stringify(e.data ?? {}), private: JSON.stringify(e.private ?? {}) };
}
export const livePhotos = (photos: PhotoRow[]) => photos.filter((p) => p.pending !== 'add').map((p) => ({ ...p, pending: null, pending_room: null, pending_alt: null }));
export const workingPhotos = (photos: PhotoRow[]) => photos.filter((p) => p.pending !== 'remove').map((p) => ({ ...p, room: p.pending_room ?? p.room, alt: p.pending_alt ?? p.alt }));

/** For the SET of an UPDATE: the waiting version becomes the version. (json_extract gives an object back as JSON text.) */
export const LAY_OVER = `${COLUMNS.map((c) => `${c} = CASE WHEN edit IS NULL THEN ${c} ELSE json_extract(edit, '$.${c}') END`).join(', ')}, edit = NULL, edit_state = NULL`;

/**
 * The photo half of approving (`keep`) or dropping an edit. Goes in the same batch, after the UPDATE of the listing: it does
 * nothing unless that emptied edit_state. The first statement returns the photos whose bytes can be deleted.
 */
export function settlePhotos(env: Env, listingId: string, keep: boolean) {
  const settled = 'listing_id = ?1 AND EXISTS (SELECT 1 FROM listings WHERE id = ?1 AND edit_state IS NULL)';
  return [
    env.DB.prepare(`DELETE FROM photos WHERE ${settled} AND pending = ?2 RETURNING id`).bind(listingId, keep ? 'remove' : 'add'),
    env.DB.prepare(
      `UPDATE photos SET ${keep ? 'room = COALESCE(pending_room, room), alt = COALESCE(pending_alt, alt), ' : ''}pending = NULL, pending_room = NULL, pending_alt = NULL WHERE ${settled}`,
    ).bind(listingId),
  ];
}
export async function deleteBytes(env: Env, listingId: string, gone: D1Result) {
  for (const { id } of gone.results as { id: string }[]) await env.MEDIA.delete(`media/${listingId}/${id}`);
}

const NOTHING_WAITS = 'edit IS NULL AND NOT EXISTS (SELECT 1 FROM photos p WHERE p.listing_id = listings.id AND COALESCE(p.pending, p.pending_room, p.pending_alt) IS NOT NULL)';
/**
 * Runs after every content change, in the same batch. updated_at moves, so an admin cannot approve what they have not seen.
 * On an approved home edit_state follows the facts: something waits, or nothing does. An edit that was sent back stays so
 * until the owner sends it again. With `ifChanged` it runs only when the statement before it changed a row.
 */
export const touch = (env: Env, listingId: string, at: string, ifChanged = true) =>
  env.DB.prepare(
    `UPDATE listings SET
       submitted_at = CASE WHEN ${APPROVED} AND edit_state IS NULL AND NOT (${NOTHING_WAITS}) THEN ?1 ELSE submitted_at END,
       review_note = CASE WHEN ${APPROVED} AND ${NOTHING_WAITS} THEN NULL ELSE review_note END,
       edit_state = CASE WHEN NOT ${APPROVED} OR ${NOTHING_WAITS} THEN NULL ELSE COALESCE(edit_state, 'waiting') END,
       updated_at = ?1
     WHERE id = ?2 AND status != 'archived'${ifChanged ? ' AND changes() > 0' : ''}`,
  ).bind(at, listingId);
