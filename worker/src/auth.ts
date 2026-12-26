import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Actor, Env } from './env';
import { HttpError } from './env';
import { loadActor, upsertUser } from './services/users';
import { b64url, fromB64url } from './util';

const COOKIE = 'eml_session';
const MAX_AGE = 30 * 86400;

async function hmacKey(secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return key;
}

export async function signSession(env: Env, userId: string, ttl = MAX_AGE) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET must be set (32+ chars)');
  const payload = b64url(new TextEncoder().encode(JSON.stringify({ uid: userId, exp: Math.floor(Date.now() / 1000) + ttl })));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(env.SESSION_SECRET), new TextEncoder().encode(payload));
  return `${payload}.${b64url(sig)}`;
}

export async function verifySession(env: Env, token: string | undefined): Promise<string | null> {
  if (!token || !env.SESSION_SECRET) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(env.SESSION_SECRET), fromB64url(sig), new TextEncoder().encode(payload));
    if (!ok) return null;
    const { uid, exp } = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    return typeof uid === 'string' && exp > Date.now() / 1000 ? uid : null;
  } catch {
    return null;
  }
}

export async function setSession(c: Context, env: Env, userId: string) {
  setCookie(c, COOKIE, await signSession(env, userId), {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export const clearSession = (c: Context) => deleteCookie(c, COOKIE, { path: '/' });

/** The signed-in person on the web, or null. Loaded fresh from D1 so role changes and blocking apply at once. */
export async function sessionActor(c: Context, env: Env): Promise<Actor | null> {
  const uid = await verifySession(env, getCookie(c, COOKIE));
  return uid ? loadActor(env, uid, 'web') : null;
}

export async function requireActor(c: Context, env: Env): Promise<Actor> {
  const a = await sessionActor(c, env);
  if (!a) throw new HttpError(401, 'sign_in', 'Sign in required');
  return a;
}

/** Only same-site relative paths, so /auth/google?next= cannot be used as an open redirect. */
export function safeNext(next: string | undefined | null) {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\') || /[\u0000-\u001f\u007f]/.test(next)) return '/app/';
  // Final check on what a browser will actually do with it: it must stay on this origin.
  try {
    if (new URL(next, 'https://eml.invalid').origin !== 'https://eml.invalid') return '/app/';
  } catch {
    return '/app/';
  }
  return next;
}

// ---------- Google sign-in (authorization code flow, server side) ----------

export async function googleStart(c: Context, env: Env, next: string) {
  const state = b64url(crypto.getRandomValues(new Uint8Array(24)));
  const secure = new URL(c.req.url).protocol === 'https:';
  setCookie(c, 'eml_oauth', `${state}|${encodeURIComponent(safeNext(next))}`, { httpOnly: true, secure, sameSite: 'Lax', path: '/auth', maxAge: 600 });
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${env.BASE_URL}/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  }).toString();
  return c.redirect(u.toString());
}

export async function googleCallback(c: Context, env: Env) {
  const cookie = getCookie(c, 'eml_oauth');
  deleteCookie(c, 'eml_oauth', { path: '/auth' });
  const url = new URL(c.req.url);
  const [state, next] = (cookie ?? '').split('|');
  if (!state || state !== url.searchParams.get('state') || !url.searchParams.get('code')) {
    throw new HttpError(400, 'bad_state', 'Sign-in expired or was opened in another browser. Start again.');
  }
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: url.searchParams.get('code')!,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${env.BASE_URL}/auth/google/callback`,
      grant_type: 'authorization_code',
    }),
  });
  if (!r.ok) throw new HttpError(400, 'google_failed', 'Google sign-in failed');
  const { id_token } = (await r.json()) as { id_token?: string };
  // The id_token came straight from Google's token endpoint over TLS, so its claims are trusted; still check them.
  const claims = JSON.parse(new TextDecoder().decode(fromB64url((id_token ?? '').split('.')[1] ?? ''))) as Record<string, any>;
  const okIss = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
  if (!okIss || claims.aud !== env.GOOGLE_CLIENT_ID || claims.exp < Date.now() / 1000 || !claims.email || claims.email_verified !== true) {
    throw new HttpError(400, 'google_failed', 'Google account could not be verified');
  }
  const actor = await upsertUser(env, claims.email, claims.name ?? null); // refuses a blocked account
  await setSession(c, env, actor.id);
  return c.redirect(safeNext(decodeURIComponent(next ?? '')));
}
