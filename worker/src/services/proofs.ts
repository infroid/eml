// Photos of how a home was handed over, and the bill or picture behind a line in the record of payments. Encrypted before they
// reach KV, like papers.ts, and only for the owner and the tenants: a partner broker, an admin and an AI cannot open them.
import { type Actor, type Env, HttpError } from '../env';
import { now, uuid } from '../util';
import { isPdf } from './papers';
import { reserveUpload, sniffImage } from './photos';
import { stayRights } from './rentals';
import { openBytes, sealBytes } from './seal';

export const MAX_PROOF_BYTES = 2 * 1024 * 1024;
/** For each side: photos of one handover, and files for one line. The other side cannot use up yours. */
export const MAX_PROOFS = { handover: 12, line: 3 };

const keyOf = (rentalId: string, id: string) => `proofs/${rentalId}/${id}`;
const missing = () => new HttpError(404, 'not_found', 'This is not here, or it is not yours to open');
const isHandover = (about: string) => about === 'in' || about === 'out';
/** What both sides agreed on stays as it is, with everything that belongs to it. For the WHERE of a statement: ?1 is the rental, ?2 what it is about. */
const OPEN = `EXISTS (SELECT 1 FROM rentals WHERE id = ?1 AND status = 'registered' AND ended_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM handovers WHERE rental_id = ?1 AND kind = ?2 AND agreed_at IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM money_lines WHERE id = ?2 AND state IN ('agreed','asked','struck'))`;

/** For a batch, after a proof came or went: the other side is asked again, and nobody has said yet that nothing is open. */
const stirred = (env: Env, actor: Actor, rentalId: string, about: string, side: string) => [
  env.DB.prepare('UPDATE rentals SET owner_done = NULL, tenants_done = NULL, updated_at = ?2 WHERE id = ?1 AND changes() > 0').bind(rentalId, now()),
  env.DB.prepare('UPDATE handovers SET side = ?3, by_id = ?4, saved_at = ?5 WHERE rental_id = ?1 AND kind = ?2 AND changes() > 0').bind(rentalId, about, side, actor.id, now()),
];

export async function addProof(env: Env, actor: Actor, rentalId: string, bytes: Uint8Array, about: string) {
  const { rental, side, leaving, lines } = await stayRights(env, actor, rentalId);
  if (!(isHandover(about) ? about === 'in' || leaving : lines.includes(about))) throw new HttpError(400, 'invalid_input', 'Say what this belongs to');
  if (bytes.length > MAX_PROOF_BYTES) throw new HttpError(413, 'too_large', `This file is over ${MAX_PROOF_BYTES / 1024 / 1024} MB`);
  const type = sniffImage(bytes) ?? (!isHandover(about) && isPdf(bytes) ? 'application/pdf' : null);
  if (!type) throw new HttpError(400, 'invalid_input', isHandover(about) ? 'Only photos: JPEG, PNG or WebP' : 'Only a photo or a PDF');
  const id = uuid(), key = keyOf(rentalId, id), max = isHandover(about) ? MAX_PROOFS.handover : MAX_PROOFS.line;
  await reserveUpload(env, actor, 'rental:add_proof', rental.listing_id, { rental: rentalId, proof: id, bytes: bytes.length });
  await env.MEDIA.put(key, (await sealBytes(env, bytes, key)) as unknown as ArrayBuffer);
  const [res] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO proofs (id, rental_id, about, side, type, bytes, added_by, created_at) SELECT ?3, ?1, ?2, ?4, ?5, ?6, ?7, ?8
       WHERE (SELECT COUNT(*) FROM proofs WHERE rental_id = ?1 AND about = ?2 AND side = ?4 AND removed_at IS NULL) < ?9 AND ${OPEN}`,
    ).bind(rentalId, about, id, side, type, bytes.length, actor.id, now(), max),
    ...stirred(env, actor, rentalId, about, side),
  ]).catch(async (e) => {
    await env.MEDIA.delete(key); // no row: do not leave the bytes behind
    throw e;
  });
  if (!res.meta.changes) {
    await env.MEDIA.delete(key);
    throw new HttpError(409, 'not_now', `This is settled already, or there are ${max} files from your side`);
  }
  return { id };
}

export async function readProof(env: Env, actor: Actor, rentalId: string, id: string) {
  await stayRights(env, actor, rentalId);
  const row = await env.DB.prepare('SELECT type FROM proofs WHERE id = ? AND rental_id = ? AND removed_at IS NULL').bind(id, rentalId).first<{ type: string }>();
  const key = keyOf(rentalId, id), sealed = row ? await env.MEDIA.get(key, 'arrayBuffer') : null;
  if (!row || !sealed) throw missing();
  return { type: row.type, bytes: await openBytes(env, new Uint8Array(sealed), key) };
}

/** Whoever added it can take it out until both agreed. The other side still sees that something was there. */
export async function deleteProof(env: Env, actor: Actor, rentalId: string, id: string) {
  const { rental, side } = await stayRights(env, actor, rentalId);
  const row = await env.DB.prepare('SELECT about FROM proofs WHERE id = ? AND rental_id = ? AND added_by = ? AND removed_at IS NULL').bind(id, rentalId, actor.id).first<{ about: string }>();
  if (!row) throw missing();
  const [res] = await env.DB.batch([
    env.DB.prepare(`UPDATE proofs SET removed_at = ?4, removed_by = ?5 WHERE id = ?3 AND rental_id = ?1 AND about = ?2 AND removed_at IS NULL AND ${OPEN}`).bind(rentalId, row.about, id, now(), actor.id),
    ...stirred(env, actor, rentalId, row.about, side),
    env.DB.prepare("INSERT INTO audit (at, actor_id, via, action, listing_id, detail) SELECT ?, ?, ?, 'rental:remove_proof', ?, ? WHERE EXISTS (SELECT 1 FROM proofs WHERE id = ? AND removed_at IS NOT NULL)").bind(now(), actor.id, actor.via, rental.listing_id, JSON.stringify({ rental: rentalId, proof: id }), id),
  ]);
  if (!res.meta.changes) throw new HttpError(409, 'not_now', 'You both agreed to this, so it stays as it is');
  await env.MEDIA.delete(keyOf(rentalId, id));
  return { ok: true };
}
