// What an agreement needs to know about a person. Everybody types their own, and nobody else can open the whole of it:
// the owner of a home sees a short version once a request is sent, whoever files the agreement sees all of it while filing.
import { type Actor, type Env, HttpError } from '../env';
import { assertInPerson } from '../permissions';
import { Details } from '../schemas';
import { isPlainObject, now } from '../util';
import { gapsIn } from './draft';
import { seal, unseal } from './seal';

const about = (userId: string) => `details:${userId}`;
export const openDetails = (env: Env, userId: string, sealed: string) => unseal<Details>(env, sealed, about(userId));

export async function readDetails(env: Env, userId: string): Promise<Details | null> {
  const r = await env.DB.prepare('SELECT sealed FROM details WHERE user_id = ?').bind(userId).first<{ sealed: string }>();
  return r ? openDetails(env, userId, r.sealed) : null;
}

export async function myDetails(env: Env, actor: Actor) {
  assertInPerson(actor);
  const details = await readDetails(env, actor.id);
  return { details, gaps: { owner: gapsIn(details, 'owner'), tenant: gapsIn(details, 'tenant') } };
}

/** Whoever read a draft with this person in it reads it again: its words have changed. */
const readAgain = (env: Env, actor: Actor) =>
  env.DB.prepare(
    `UPDATE rental_people SET agreed = NULL WHERE rental_id IN (SELECT r.id FROM rentals r JOIN listings l ON l.id = r.listing_id
       WHERE r.status = 'reading' AND (l.owner_id = ?1 OR EXISTS (SELECT 1 FROM rental_people me WHERE me.rental_id = r.id AND me.email = ?2)))`,
  ).bind(actor.id, actor.email);

/** Replaces what was there. `consent` is the ticked box under the form: without it nothing is stored. */
export async function saveDetails(env: Env, actor: Actor, raw: unknown) {
  assertInPerson(actor);
  const { consent, ...rest } = isPlainObject(raw) ? raw : {};
  if (consent !== true) throw new HttpError(400, 'consent', 'Tick the box first: we keep your details only if you agree.');
  const parsed = Details.safeParse(rest);
  if (!parsed.success) throw new HttpError(400, 'invalid_input', 'Some details are not right yet', parsed.error.issues);
  const t = now();
  const before = await readDetails(env, actor.id).catch(() => null); // what cannot be opened any more can still be replaced
  const same = JSON.stringify(before) === JSON.stringify(parsed.data);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO details (user_id, sealed, consent_at, updated_at) VALUES (?1, ?2, ?3, ?3) ON CONFLICT (user_id) DO UPDATE SET sealed = ?2, consent_at = ?3, updated_at = ?3').bind(actor.id, await seal(env, parsed.data, about(actor.id)), t),
    ...(same ? [] : [readAgain(env, actor)]),
  ]);
  return myDetails(env, actor);
}

/** Gone at once. What went to somebody who is filing an agreement right now stays with that agreement until it is registered. */
export async function deleteDetails(env: Env, actor: Actor) {
  assertInPerson(actor);
  await env.DB.batch([env.DB.prepare('DELETE FROM details WHERE user_id = ?').bind(actor.id), readAgain(env, actor)]);
  return { ok: true };
}
