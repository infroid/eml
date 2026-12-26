import { env, exports } from 'cloudflare:workers';
import { signSession } from '../src/auth';
import type { Env } from '../src/env';
import { upsertUser } from '../src/services/users';

export const E = env as unknown as Env;
const BASE = 'https://eml.test';

export async function user(email: string, name = email.split('@')[0]) {
  const actor = await upsertUser(E, email, name);
  return { actor, cookie: `eml_session=${await signSession(E, actor.id)}` };
}

export async function api(cookie: string | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const h: Record<string, string> = { Origin: BASE, ...headers };
  if (cookie) h.Cookie = cookie;
  let payload: BodyInit | undefined;
  if (body instanceof Uint8Array) payload = body as unknown as BodyInit;
  else if (body !== undefined) (h['Content-Type'] = 'application/json'), (payload = JSON.stringify(body));
  const res = await (exports as any).default.fetch(new Request(BASE + path, { method, headers: h, body: payload, redirect: 'manual' }));
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* html or empty */ }
  return { status: res.status, json, text, headers: res.headers };
}

// 1x1 JPEG-ish header: passes the magic-number check
export const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);

export const FULL = {
  title: '2 BHK in Test Society, Baner',
  summary: 'Bright semi-furnished 2 BHK near the main road.',
  description: 'A bright 2 BHK on the 5th floor.\n\nClose to schools.',
  location: { city: 'Pune', locality: 'Baner', society: 'Test Society', pincode: '411045' },
  unit: { configuration: '2 BHK', bedrooms: 2, bathrooms: 2, carpetAreaSqft: 800, furnishing: 'semi-furnished' as const },
  rental: { expectedRent: 30000, securityDeposit: 90000, availableFrom: '2027-01-15' },
  contact: { name: 'Asha', phone: '+919800000001', publishPhone: false },
  portalLinks: [{ platform: 'nobroker' as const, url: 'https://www.nobroker.in/property/test' }],
  flatNumber: 'B-502',
  notes: 'Key with security',
};

export async function completeListing(cookie: string, overrides: Record<string, unknown> = {}) {
  const c = await api(cookie, 'POST', '/api/listings', { ...FULL, ...overrides });
  if (c.status !== 201) throw new Error('create failed: ' + c.text);
  for (let i = 0; i < 3; i++) {
    const p = await api(cookie, 'POST', `/api/listings/${c.json.id}/photos?room=living`, JPEG);
    if (p.status !== 201) throw new Error('photo failed: ' + p.text);
  }
  return c.json.id as string;
}

/** Approve what the admin currently sees in the queue (approval is bound to that revision). */
export async function approve(cookie: string, id: string) {
  const q = await api(cookie, 'GET', '/api/admin/queue');
  const seen = q.json?.find((l: any) => l.id === id);
  return api(cookie, 'POST', `/api/admin/listings/${id}/approve`, { revision: seen?.updatedAt ?? 'missing' });
}
