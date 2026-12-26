// What has to be done when tenants move in, and again when they leave: steps the owner writes down for a home, by hand or
// through their own AI. The two are one list, in which a step for moving out has the phase `out`.
//
//   home's list (move_plans) ──copy when registered──► the agreement's list (rentals.move_in) ◄── ticks (move_ticks)
//   owner, or the owner's AI                            owner, web only                           whoever's step it is
//
// Nothing here is sent to anybody: an email step only gives the owner the words, filled in, for their own mail app.
import type { z } from 'zod';
import { longDate, plural } from '../../../design/html';
import { type Actor, type Env, HttpError } from '../env';
import { type MailWord, bracesIn } from '../mail-words';
import { assertOwner } from '../permissions';
import { DealPlan, MovePlan, type MoveStep, type Terms } from '../schemas';
import { now, uuid } from '../util';
import { audit } from './audit';
import { endOf } from './draft';
import { editableRow } from './listings';
import { plusDays } from './leave';
import { seal, unseal } from './seal';

/** A step in an agreement. The id ties the ticks to it. */
export type DealStep = MoveStep & { id: string };
export interface Tick { step_id: string; user_id: string; at: string }
export interface Mover { id: string | null; name: string; email: string; joined: boolean }

const inMoveIn = (rentalId: string) => `move-in:${rentalId}`;
function checked<T>(schema: z.ZodType<T>, steps: unknown): T {
  const ok = schema.safeParse(steps);
  if (!ok.success) throw new HttpError(400, 'invalid_input', 'Something is not filled in right', ok.error.issues);
  return ok.data;
}

// ---------- the home's list ----------

/** `revision` names the version that was read. Whoever saves gives it back, so nobody overwrites what they have not seen. */
export async function planOf(env: Env, listingId: string): Promise<{ steps: MoveStep[]; revision: string | null }> {
  const row = await env.DB.prepare('SELECT steps, updated_at FROM move_plans WHERE listing_id = ?').bind(listingId).first<{ steps: string; updated_at: string }>();
  return row ? { steps: JSON.parse(row.steps), revision: row.updated_at } : { steps: [], revision: null };
}

/** Admins edit homes, but not this list: it decides what tenants are told and where the owner's email goes. */
async function ownHome(env: Env, actor: Actor, listingId: string) {
  const home = await editableRow(env, actor, listingId);
  assertOwner(actor, home.owner_id);
  return home;
}

export async function getPlan(env: Env, actor: Actor, listingId: string) {
  const home = await ownHome(env, actor, listingId);
  return { title: home.title, ...(await planOf(env, listingId)) };
}

export async function setPlan(env: Env, actor: Actor, listingId: string, steps: unknown, revision?: string | null) {
  await ownHome(env, actor, listingId);
  const list = checked(MovePlan, steps);
  const res = await env.DB.prepare(
    `INSERT INTO move_plans (listing_id, steps, updated_at) VALUES (?1, ?2, ?3)
     ON CONFLICT (listing_id) DO UPDATE SET steps = excluded.steps, updated_at = excluded.updated_at WHERE move_plans.updated_at = ?4`,
  ).bind(listingId, JSON.stringify(list), now(), revision ?? null).run();
  if (!res.meta.changes) throw new HttpError(409, 'conflict', 'These steps changed in the meantime, or you have not read them yet. Here is how they stand now.', await planOf(env, listingId));
  await audit(env, actor, 'move_in_steps', listingId, { steps: list.length });
  return getPlan(env, actor, listingId);
}

// ---------- an agreement's own list ----------

const sealSteps = (env: Env, rentalId: string, steps: DealStep[]) => (steps.length ? seal(env, steps, inMoveIn(rentalId)) : null);
export const stepsOf = async (env: Env, r: { id: string; move_in: string | null }): Promise<DealStep[]> => (r.move_in ? unseal<DealStep[]>(env, r.move_in, inMoveIn(r.id)) : []);

/** Names one version of an agreement's list: how its sealed copy begins, which is random and new with every save. */
export const listVersion = (r: { move_in: string | null }) => r.move_in?.slice(0, 22) ?? null;

/** The home's list as this agreement's own copy, for the row that is being registered. Who lives there already gets only the steps for moving out. */
export async function copyPlan(env: Env, listingId: string, rentalId: string, livesThere = false) {
  const all = (await planOf(env, listingId)).steps, steps = livesThere ? inPhase(all, 'out') : all;
  return sealSteps(env, rentalId, steps.map((s) => ({ ...s, id: uuid() })));
}

/** What the owner typed, with the ids of the steps that stay. A step that now belongs to somebody else, or whose email says
 * something else or goes elsewhere, starts afresh. */
export async function editSteps(env: Env, r: { id: string; move_in: string | null }, body: unknown) {
  const same = (s: MoveStep) => JSON.stringify([s.by, s.phase, s.mail && [s.mail.to, !!s.mail.copyTenants, s.mail.subject, s.mail.body]]);
  const old = new Map((await stepsOf(env, r)).map((s) => [s.id, same(s)]));
  const next = checked(DealPlan, body).map((s) => {
    const stays = !!s.id && old.get(s.id) === same(s);
    if (stays) old.delete(s.id!); // an id counts once
    return { ...s, id: stays ? s.id! : uuid() };
  });
  return { sealed: await sealSteps(env, r.id, next), ids: next.map((s) => s.id) };
}

export type Phase = 'in' | 'out';
export const inPhase = <S extends MoveStep>(steps: S[], phase: Phase) => steps.filter((s) => (s.phase === 'out') === (phase === 'out'));
const mine = (s: MoveStep, owner: boolean) => (s.by === 'owner') === owner;
const doneBy = (ticks: Tick[], stepId: string, userId: string | null) => ticks.some((t) => t.step_id === stepId && t.user_id === userId);
/** One tick settles a step, except where every tenant has to do it for themselves. */
const settledFor = (s: DealStep, ticks: Tick[], userId: string) => (s.by === 'each' ? doneBy(ticks, s.id, userId) : ticks.some((t) => t.step_id === s.id));
/** How many steps still wait for this person. */
export const openSteps = (steps: DealStep[], ticks: Tick[], userId: string, owner: boolean) => steps.filter((s) => mine(s, owner) && !settledFor(s, ticks, userId)).length;

/** The step somebody wants to tick, if it is theirs. */
export function ownStep(steps: DealStep[], id: unknown, owner: boolean) {
  const s = steps.find((x) => x.id === id);
  if (!s) throw new HttpError(404, 'not_found', 'This step is not on the list any more');
  if (!mine(s, owner)) throw new HttpError(403, 'not_yours', 'This step belongs to somebody else');
  return s;
}

/** Writes a tick if the list is still the one that was read, and the tenant is still in the agreement. */
export const tickIfStands = (env: Env, r: { id: string; move_in: string | null }, stepId: string, userId: string, owner: boolean) =>
  env.DB.prepare(
    `INSERT OR IGNORE INTO move_ticks (rental_id, step_id, user_id, at) SELECT ?1, ?2, ?3, ?4
     WHERE EXISTS (SELECT 1 FROM rentals WHERE id = ?1 AND move_in = ?5)
       AND (?6 OR EXISTS (SELECT 1 FROM rental_people p JOIN users u ON u.email = p.email WHERE p.rental_id = ?1 AND u.id = ?3 AND p.state = 'joined'))`,
  ).bind(r.id, stepId, userId, now(), r.move_in, owner ? 1 : 0);

/** `last`: the day the stay ends, when that is another one than in the agreement. */
export interface Facts { terms: Terms & { registration?: { number: string; on: string } }; last?: string; flat?: string | null; building?: string | null; owner?: string | null; movers: Mover[] }
/** The owner's email with everything the agreement knows. What it does not know stays in square brackets, and is named. */
export function fillMail(mail: NonNullable<MoveStep['mail']>, f: Facts) {
  const { start, months, registration, premises } = f.terms, names = f.movers.map((m) => m.name);
  const known: Record<MailWord, string | null | undefined> = {
    flat: premises?.flat || f.flat, building: premises?.building || f.building, owner: f.owner,
    tenants: names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0],
    'first day': start && longDate(start), 'last day': f.last ? longDate(f.last) : start && months ? longDate(endOf(start, months)) : null, months: months ? plural(months, 'month') : null,
    'registration number': registration?.number, 'registered on': registration && longDate(registration.on),
  };
  const fill = (s: string) => s.replace(/\{([^{}\n]*)\}/g, (_, w: MailWord) => known[w] || `[${w}]`);
  const listed = names.map((n, i) => `${i + 1}. ${n}`).join('\n');
  // On a line of its own the tenants become a list, as people write it in a letter.
  const body = names.length ? mail.body.replace(/^[ \t]*\{tenants\}[ \t]*$/gm, () => listed) : mail.body;
  return {
    to: mail.to, cc: mail.copyTenants ? f.movers.map((m) => m.email) : [], subject: fill(mail.subject), body: fill(body),
    gaps: [...new Set(bracesIn(mail.subject + mail.body))].filter((w) => !known[w as MailWord]),
  };
}

const dueOn = (from: string | undefined, due: number | undefined) => (from && due != null ? plusDays(from, due) : null);
/** The list as one person in the agreement sees it. The tenants read what the owner's email says about them, not the email. */
export function moveInFor(steps: DealStep[], ticks: Tick[], me: { id: string; owner: boolean }, facts: Facts) {
  const { start, months } = facts.terms, last = facts.last ?? (start && months ? endOf(start, months) : undefined), joined = facts.movers.filter((m) => m.joined);
  return steps.map((s) => {
    const { mail, due, ...plain } = s, own = ticks.filter((t) => t.step_id === s.id);
    const each = s.by === 'each' ? facts.movers.map((m) => ({ name: m.name, me: m.id === me.id, done: m.joined && doneBy(own, s.id, m.id) })) : null;
    const done = each ? joined.length === facts.movers.length && each.every((x) => x.done) : own.length > 0;
    return {
      ...plain, on: dueOn(s.phase === 'out' ? last : start, due), mine: mine(s, me.owner), settled: settledFor(s, own, me.id), done, each,
      doneOn: own.length ? own.map((t) => t.at).sort().at(-1)! : null, undo: doneBy(own, s.id, me.id),
      doneBy: s.by === 'one' && own.length ? (facts.movers.find((m) => m.id === own[0].user_id)?.name ?? null) : null,
      mail: mail && me.owner && !own.length ? fillMail(mail, facts) : null,
      tells: mail && !me.owner ? { to: mail.to, copy: !!mail.copyTenants, about: [...new Set(bracesIn(mail.subject + mail.body))] } : null,
    };
  });
}
