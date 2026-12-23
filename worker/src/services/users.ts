import type { Actor, Env, Via } from '../env';
import { now, uuid } from '../util';

interface UserRow {
  id: string;
  email: string;
  name: string | null;
  role: 'owner' | 'admin';
  can_list: number;
  disabled: number;
}

const list = (s: string) => s.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

function toActor(r: UserRow, via: Via): Actor {
  return { id: r.id, email: r.email, name: r.name, role: r.role, canList: !!r.can_list, via };
}

/** Called on Google sign-in. Admin and allowed e-mails (env vars) are promoted automatically. */
export async function upsertUser(env: Env, email: string, name: string | null): Promise<Actor> {
  email = email.toLowerCase();
  const admin = list(env.ADMIN_EMAILS).includes(email);
  const allowed = admin || list(env.ALLOWED_EMAILS).includes(email);
  const existing = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<UserRow>();
  const t = now();
  if (existing) {
    // ALLOWED_EMAILS only grants listing rights when the account is created. After that the admin's switch wins,
    // so clearing "May list" is not undone by the next sign-in.
    const role = admin ? 'admin' : existing.role;
    const canList = existing.can_list;
    await env.DB.prepare('UPDATE users SET name = COALESCE(?, name), role = ?, can_list = ?, last_login_at = ? WHERE id = ?')
      .bind(name, role, canList, t, existing.id)
      .run();
    return toActor({ ...existing, name: name ?? existing.name, role, can_list: canList }, 'web');
  }
  const id = uuid();
  const role = admin ? 'admin' : 'owner';
  await env.DB.prepare('INSERT INTO users (id, email, name, role, can_list, created_at, last_login_at) VALUES (?,?,?,?,?,?,?)')
    .bind(id, email, name, role, allowed ? 1 : 0, t, t)
    .run();
  return { id, email, name, role, canList: allowed, via: 'web' };
}

/** Loads the current user on every request, so a disabled account or changed role takes effect at once. */
export async function loadActor(env: Env, userId: string, via: Via): Promise<Actor | null> {
  const r = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
  if (!r || r.disabled) return null;
  return toActor(r, via);
}

export async function listUsers(env: Env) {
  const { results } = await env.DB.prepare(
    'SELECT id, email, name, role, can_list, disabled, created_at, last_login_at FROM users ORDER BY created_at DESC LIMIT 200',
  ).all();
  return results;
}

export async function setCanList(env: Env, userId: string, canList: boolean) {
  const r = await env.DB.prepare('UPDATE users SET can_list = ? WHERE id = ?').bind(canList ? 1 : 0, userId).run();
  return r.meta.changes > 0;
}
