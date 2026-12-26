import { type Actor, type Env, HttpError, type Role, type Via } from '../env';
import { assertHumanAdmin } from '../permissions';
import { Offer } from '../schemas';
import { likeAny, now, uuid } from '../util';
import { audit } from './audit';
import type { Partner } from './fees';

interface UserRow {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  disabled: number;
}

const list = (s: string) => s.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
const toActor = (r: UserRow, via: Via): Actor => ({ id: r.id, email: r.email, name: r.name, role: r.role, via });

/** Called on Google sign-in. A blocked person is refused. ADMIN_EMAILS (env var) always gets in as an admin: the way back in. */
export async function upsertUser(env: Env, email: string, name: string | null): Promise<Actor> {
  email = email.toLowerCase();
  const admin = list(env.ADMIN_EMAILS).includes(email);
  const existing = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<UserRow>();
  const t = now();
  if (!existing) {
    const id = uuid();
    const role = admin ? 'admin' : 'member';
    await env.DB.prepare('INSERT INTO users (id, email, name, role, created_at, last_login_at) VALUES (?,?,?,?,?,?)').bind(id, email, name, role, t, t).run();
    return { id, email, name, role, via: 'web' };
  }
  if (existing.disabled && !admin) throw new HttpError(403, 'blocked', 'This account is blocked');
  const role = admin ? 'admin' : existing.role;
  await env.DB.prepare('UPDATE users SET name = COALESCE(?, name), role = ?, disabled = 0, last_login_at = ? WHERE id = ? AND (disabled = 0 OR ?)')
    .bind(name, role, t, existing.id, admin ? 1 : 0)
    .run();
  const actor = toActor({ ...existing, name: name ?? existing.name, role }, 'web');
  if (role !== existing.role || existing.disabled) await audit(env, actor, 'admin_restored', null, { user: existing.id });
  return actor;
}

/** Loads the current user on every request, so a blocked account or changed role takes effect at once. */
export async function loadActor(env: Env, userId: string, via: Via): Promise<Actor | null> {
  const r = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
  if (!r || r.disabled) return null;
  return toActor(r, via);
}

// ---------- people (web admin only) ----------

export const PAGE = 50;

export async function listUsers(env: Env, actor: Actor, f: { q?: string; page?: number }) {
  assertHumanAdmin(actor);
  const find = likeAny(['u.email', 'u.name'], f.q);
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.role, u.disabled, u.created_at, u.last_login_at,
       (SELECT COUNT(*) FROM listings l WHERE l.owner_id = u.id AND l.status != 'archived') AS homes,
       (SELECT COUNT(*) FROM listings l WHERE l.owner_id = u.id AND l.status = 'published') AS live, ${OFFER}
     FROM users u LEFT JOIN partners o ON o.user_id = u.id WHERE ${find.sql} ORDER BY u.created_at DESC, u.id LIMIT ? OFFSET ?`,
  )
    .bind(...find.args, PAGE + 1, ((f.page ?? 1) - 1) * PAGE)
    .all<any>();
  return {
    hasMore: results.length > PAGE,
    results: results.slice(0, PAGE).map((u) => ({ id: u.id, email: u.email, name: u.name, role: u.role as Role, blocked: !!u.disabled, homes: u.homes, live: u.live, createdAt: u.created_at, lastSeenAt: u.last_login_at, ...(u.role === 'broker' ? { offer: offerOf(u) } : {}) })),
  };
}

async function person(env: Env, id: string) {
  const r = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>();
  if (!r) throw new HttpError(404, 'not_found', 'Person not found');
  return r;
}
/** Checked again inside the statement: whoever acts is still an admin and never the target, so one admin always remains. */
const STILL_ADMIN = "id != ?1 AND EXISTS (SELECT 1 FROM users me WHERE me.id = ?1 AND me.role = 'admin' AND me.disabled = 0)";
const record = (env: Env, a: Actor, action: string, userId: string) =>
  env.DB.prepare('INSERT INTO audit (at, actor_id, via, action, detail) SELECT ?, ?, ?, ?, ? WHERE changes() > 0').bind(now(), a.id, a.via, action, JSON.stringify({ user: userId }));
const refused = () => new HttpError(403, 'admin_only', 'You are no longer an admin, or this person changed in the meantime. Reload the page.');

/** Sign-in and connected AI apps stop at once (loadActor), and live homes go offline. After an unblock the owner opens them again. */
export async function setBlocked(env: Env, actor: Actor, userId: string, blocked: boolean) {
  assertHumanAdmin(actor);
  const p = await person(env, userId);
  if (p.id === actor.id) throw new HttpError(409, 'yourself', 'You cannot block yourself');
  if (blocked && p.role === 'admin') throw new HttpError(409, 'is_admin', 'Remove this person as an admin first');
  if (!!p.disabled === blocked) return { ok: true, paused: 0 };
  const t = now();
  const [res, , , homes] = await env.DB.batch([
    env.DB.prepare(`UPDATE users SET disabled = ?3 WHERE id = ?2 AND (?3 = 0 OR role != 'admin') AND ${STILL_ADMIN}`).bind(actor.id, userId, blocked ? 1 : 0),
    record(env, actor, blocked ? 'block' : 'unblock', userId),
    // Before the homes change: one history line for each, so its owner's block is what explains the pause.
    env.DB.prepare("INSERT INTO audit (at, actor_id, via, action, listing_id) SELECT ?, ?, ?, 'offline_blocked', id FROM listings WHERE owner_id = ? AND status = 'published' AND (SELECT disabled FROM users WHERE id = owner_id) = 1").bind(t, actor.id, actor.via, userId),
    env.DB.prepare("UPDATE listings SET status = 'paused', updated_at = ? WHERE owner_id = ? AND status = 'published' AND (SELECT disabled FROM users WHERE id = owner_id) = 1").bind(t, userId),
  ]);
  if (!res.meta.changes) throw refused();
  return { ok: true, paused: homes.meta.changes };
}

const ROLE_ACTION = { admin: ['make_admin', 'remove_admin'], broker: ['make_partner', 'remove_partner'] } as const;
/** The columns of `partners o`. Without a row a partner does both services and has named no fee. */
const OFFER = 'COALESCE(o.registers, 1) AS registers, COALESCE(o.police, 1) AS police, o.fee_registration, o.fee_police, o.fee_both, COALESCE(o.charges, 0) AS charges, o.includes';
const offerOf = (o: any) => ({ registers: !!o.registers, police: !!o.police, fees: { registration: o.fee_registration, police: o.fee_police, both: o.fee_both }, charges: !!o.charges, includes: o.includes });
/** Everybody an owner can hand a service to, with what they do and ask for. */
export async function allPartners(env: Env): Promise<Partner[]> {
  const { results } = await env.DB.prepare(`SELECT u.id, u.name, u.email, ${OFFER} FROM users u LEFT JOIN partners o ON o.user_id = u.id WHERE u.role = 'broker' AND u.disabled = 0 ORDER BY u.name`).all<any>();
  return results.map((p) => ({ id: p.id, name: p.name ?? p.email, ...offerOf(p) }));
}
/** What a partner does and asks for. An agreement that is running keeps the fee its owner was shown. */
export async function setOffer(env: Env, actor: Actor, userId: string, body: unknown) {
  assertHumanAdmin(actor);
  const p = await person(env, userId), o = Offer.safeParse(body);
  if (!o.success) throw new HttpError(400, 'invalid_input', o.error.issues[0].message, o.error.issues);
  if (p.role !== 'broker') throw new HttpError(409, 'not_partner', 'Make this person a partner first');
  const { registers, police, fees, charges, includes } = o.data;
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO partners (user_id, registers, police, fee_registration, fee_police, fee_both, charges, includes, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
      ON CONFLICT (user_id) DO UPDATE SET registers = ?2, police = ?3, fee_registration = ?4, fee_police = ?5, fee_both = ?6, charges = ?7, includes = ?8, updated_at = ?9`)
      .bind(userId, registers ? 1 : 0, police ? 1 : 0, registers ? fees.registration : null, police ? fees.police : null, registers && police ? fees.both : null, registers && charges ? 1 : 0, includes || null, now()),
    record(env, actor, 'partner_services', userId),
  ]);
  return { ok: true };
}

/** Name an admin or a partner broker, or make one a member again. A partner sees only the agreements an owner hands to them. */
export async function setRole(env: Env, actor: Actor, userId: string, role: Role) {
  assertHumanAdmin(actor);
  const p = await person(env, userId);
  if (p.id === actor.id) throw new HttpError(409, 'yourself', 'You cannot change your own role. Another admin can.');
  if (p.disabled) throw new HttpError(409, 'blocked', 'Unblock this person first');
  if (p.role === role) return { ok: true };
  if (role !== 'member' && p.role !== 'member') throw new HttpError(409, 'has_role', `Remove this person as ${p.role === 'admin' ? 'an admin' : 'a partner'} first`);
  const action = role === 'member' ? ROLE_ACTION[p.role as 'admin' | 'broker'][1] : ROLE_ACTION[role][0];
  const [res] = await env.DB.batch([
    env.DB.prepare(`UPDATE users SET role = ?3 WHERE id = ?2 AND role = ?4 AND disabled = 0 AND ${STILL_ADMIN}`).bind(actor.id, userId, role, p.role),
    record(env, actor, action, userId),
  ]);
  if (!res.meta.changes) throw refused();
  return { ok: true };
}
