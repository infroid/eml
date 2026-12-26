// The registered agreement and what comes with it. Encrypted before it reaches KV, never public, never cached.
import { type Actor, type Env, HttpError } from '../env';
import { PAPER_KINDS, type PaperKind } from '../schemas';
import { now, uuid } from '../util';
import { reserveUpload } from './photos';
import { aboutPaper, closedBefore, paperRights } from './rentals';
import { openBytes, seal, sealBytes } from './seal';

export const MAX_PAPER_BYTES = 4 * 1024 * 1024;
export const MAX_PAPERS = 10;

const keyOf = (rentalId: string, id: string) => `papers/${rentalId}/${id}`;
export const isPdf = (b: Uint8Array) => b.length > 100 && String.fromCharCode(...b.slice(0, 5)) === '%PDF-';
/** A file name people recognise, without anything a header or a path could trip over. */
const cleanName = (s: string) => `${s.replace(/\.pdf$/i, '').replace(/[^\p{L}\p{N} ._()-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Paper'}.pdf`;
const missing = () => new HttpError(404, 'not_found', 'This paper is not here, or it is not yours to open');

export async function addPaper(env: Env, actor: Actor, rentalId: string, bytes: Uint8Array, meta: { kind?: string; name?: string }) {
  const { rental, mayAdd, only } = await paperRights(env, actor, rentalId);
  if (!mayAdd) throw new HttpError(403, 'not_yours', 'Papers are added by whoever files the agreement, or by the owner');
  const kind = PAPER_KINDS.find((k) => k === meta.kind) as PaperKind | undefined;
  if (!kind) throw new HttpError(400, 'invalid_input', 'Say which paper this is');
  if (only && kind !== only) throw new HttpError(403, 'not_yours', 'Only the police report is yours to add');
  if (bytes.length > MAX_PAPER_BYTES) throw new HttpError(413, 'too_large', `This file is over ${MAX_PAPER_BYTES / 1024 / 1024} MB`);
  if (!isPdf(bytes)) throw new HttpError(400, 'invalid_input', 'Only PDF files');
  const id = uuid(), key = keyOf(rentalId, id);
  await reserveUpload(env, actor, 'rental:add_paper', rental.listing_id, { rental: rentalId, paper: id, bytes: bytes.length });
  await env.MEDIA.put(key, (await sealBytes(env, bytes, key)) as unknown as ArrayBuffer);
  const res = await env.DB.prepare(
    `INSERT INTO papers (id, rental_id, kind, name, bytes, added_by, created_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
     WHERE (SELECT COUNT(*) FROM papers WHERE rental_id = ?2 AND removed_at IS NULL) < ?8 AND EXISTS (SELECT 1 FROM rentals WHERE id = ?2 AND status = ?9)`,
  ).bind(id, rentalId, kind, cleanName(meta.name ?? ''), bytes.length, actor.id, now(), MAX_PAPERS, rental.status).run().catch(async (e) => {
    await env.MEDIA.delete(key); // no row: do not leave the bytes behind
    throw e;
  });
  if (!res.meta.changes) {
    await env.MEDIA.delete(key);
    throw new HttpError(429, 'quota', `Up to ${MAX_PAPERS} papers for each agreement`);
  }
  return { id };
}

export async function readPaper(env: Env, actor: Actor, rentalId: string, id: string) {
  const { rental, mayOpen, only } = await paperRights(env, actor, rentalId);
  const row = mayOpen ? await env.DB.prepare('SELECT name FROM papers WHERE id = ?1 AND rental_id = ?2 AND removed_at IS NULL AND (?3 IS NULL OR kind = ?3)').bind(id, rentalId, only).first<{ name: string }>() : null;
  const key = keyOf(rentalId, id);
  const sealed = row ? await env.MEDIA.get(key, 'arrayBuffer') : null;
  if (!row || !sealed) throw missing();
  const bytes = await openBytes(env, new Uint8Array(sealed), key);
  await env.DB.prepare("INSERT INTO audit (at, actor_id, via, action, listing_id, detail) VALUES (?, ?, ?, 'rental:open_paper', ?, ?)").bind(now(), actor.id, actor.via, rental.listing_id, JSON.stringify({ rental: rentalId, paper: id })).run();
  return { name: row.name, bytes };
}

/**
 * The owner removes any paper. A partner can take back what they added themselves, while that service is theirs to do.
 * Once the agreement is registered the tenants can open its papers, so a paper that goes leaves a line behind: who, when and why.
 */
export async function deletePaper(env: Env, actor: Actor, rentalId: string, id: string, why?: unknown) {
  const { rental, part, mayAdd, only } = await paperRights(env, actor, rentalId);
  if (!mayAdd) throw missing();
  const yours = 'id = ?1 AND rental_id = ?2 AND (?3 = 1 OR added_by = ?4) AND (?5 IS NULL OR kind = ?5)', args = [id, rentalId, part === 'owner' ? 1 : 0, actor.id, only];
  const note = typeof why === 'string' ? why.trim().slice(0, 300) : '';
  if (rental.status === 'registered' && !note) throw new HttpError(400, 'invalid_input', 'Say why you remove it. The others see this line.');
  const [res] = await env.DB.batch([
    rental.status === 'registered'
      ? env.DB.prepare(`UPDATE papers SET removed_at = ?6, removed_by = ?4, why = ?7 WHERE ${yours} AND removed_at IS NULL`).bind(...args, now(), await seal(env, note, aboutPaper(id)))
      : env.DB.prepare(`DELETE FROM papers WHERE ${yours}`).bind(...args),
    env.DB.prepare("INSERT INTO audit (at, actor_id, via, action, listing_id, detail) SELECT ?, ?, ?, 'rental:remove_paper', ?, ? WHERE changes() > 0").bind(now(), actor.id, actor.via, rental.listing_id, JSON.stringify({ rental: rentalId, paper: id })),
  ]);
  if (!res.meta.changes) throw missing();
  await env.MEDIA.delete(keyOf(rentalId, id));
  return { ok: true };
}

/**
 * Requests that came to nothing are deleted 30 days after they ended, with every paper that was added to them. Runs as people open their lists.
 * One in which money was written down stays: a token that was paid does not disappear with the request.
 */
export async function sweepClosed(env: Env) {
  const { results } = await env.DB.prepare("SELECT r.id, p.id AS paper FROM rentals r LEFT JOIN papers p ON p.rental_id = r.id WHERE r.status = 'closed' AND r.updated_at <= ? AND NOT EXISTS (SELECT 1 FROM money_lines m WHERE m.rental_id = r.id) LIMIT 50").bind(closedBefore()).all<{ id: string; paper: string | null }>();
  if (!results.length) return;
  await Promise.all(results.flatMap((r) => (r.paper ? [env.MEDIA.delete(keyOf(r.id, r.paper))] : [])));
  await env.DB.batch(results.flatMap((r) => [
    env.DB.prepare('DELETE FROM papers WHERE id = ?').bind(r.paper),
    env.DB.prepare("DELETE FROM rentals WHERE id = ?1 AND status = 'closed' AND NOT EXISTS (SELECT 1 FROM papers WHERE rental_id = ?1)").bind(r.id),
  ]));
}
