import { describe, expect, it } from 'vitest';
import { E, FULL, JPEG, api, approve, completeListing, user } from './helpers';

const people = async () => ({ owner: await user('friend@example.com', 'Asha Rao'), admin: await user('admin@example.com'), other: await user('other@example.com') });
async function live(owner: { cookie: string }, admin: { cookie: string }, overrides: Record<string, unknown> = {}) {
  const id = await completeListing(owner.cookie, overrides);
  await api(owner.cookie, 'POST', `/api/listings/${id}/submit`);
  const l = (await approve(admin.cookie, id)).json;
  return { id, slug: l.slug as string, photo: l.photos[0].url as string };
}
const post = (who: { cookie: string }, path: string, body: unknown = {}) => api(who.cookie, 'POST', path, body);
const get = async (who: { cookie: string }, path: string) => (await api(who.cookie, 'GET', path)).json;

describe('admin pages', () => {
  it('are closed to members and visitors', async () => {
    const { owner, admin, other } = await people();
    const { id } = await live(owner, admin);
    const calls: [string, string, unknown?][] = [
      ['GET', '/api/admin/listings'], ['GET', '/api/admin/users'], ['GET', '/api/admin/history'], ['GET', '/api/admin/check'], ['GET', '/api/admin/queue'],
      ['POST', `/api/admin/listings/${id}/take-down`, { reason: 'x' }], ['POST', `/api/admin/users/${owner.actor.id}/blocked`, { value: true }], ['POST', `/api/admin/users/${other.actor.id}/role`, { role: 'admin' }],
    ];
    for (const [m, p, b] of calls) {
      expect((await api(other.cookie, m, p, b)).status, p).toBe(403);
      expect((await api(null, m, p, b)).status, p).toBe(401);
    }
    expect((await api(null, 'GET', '/api/public/listings')).json.results).toHaveLength(1);
  });
});

describe('all homes', () => {
  it('lists every home with its state, and finds one by home or person', async () => {
    const { owner, admin, other } = await people();
    const { id } = await live(owner, admin);
    const draft = (await api(other.cookie, 'POST', '/api/listings', { title: 'Sea view villa', location: { city: 'Goa', society: 'Palm Court' } })).json.id;
    const gone = (await api(other.cookie, 'POST', '/api/listings', { title: 'Removed long ago' })).json.id;
    await api(other.cookie, 'DELETE', `/api/listings/${gone}`);
    await api(owner.cookie, 'PATCH', `/api/listings/${id}`, { summary: 'Changed words' });
    const found = async (q = '') => (await get(admin, `/api/admin/listings?q=${encodeURIComponent(q)}`)).results.map((r: any) => r.id);
    expect(await found()).toEqual([id, draft, gone]); // removed ones last
    expect((await get(admin, '/api/admin/listings')).results[0]).toMatchObject({ title: FULL.title, status: 'published', edit: 'waiting', ownerEmail: 'friend@example.com', ownerName: 'Asha Rao', ownerBlocked: false, place: 'Test Society, Baner, Pune' });
    expect(await found('palm')).toEqual([draft]);
    expect(await found('asha')).toEqual([id]);
    expect(await found('FRIEND@')).toEqual([id]);
    expect(await found('100%')).toEqual([]);
  });

  it('pages through many homes', async () => {
    const { owner, admin } = await people();
    await E.DB.batch(Array.from({ length: 60 }, (_, i) => E.DB.prepare("INSERT INTO listings (id, owner_id, slug, status, title, created_at, updated_at) VALUES (?1, ?2, ?1, 'draft', 'Home', '2026-01-01', ?3)").bind(`h-${i}`, owner.actor.id, `2026-01-01T00:${String(i).padStart(2, '0')}:00.000Z`)));
    const [one, two] = [await get(admin, '/api/admin/listings'), await get(admin, '/api/admin/listings?page=2')];
    expect([one.results.length, one.hasMore, two.results.length, two.hasMore]).toEqual([50, true, 10, false]);
    expect(new Set([...one.results, ...two.results].map((r: any) => r.id)).size).toBe(60);
  });
});

describe('take down', () => {
  it('needs a reason, hides the page and its photos, and works like a send-back', async () => {
    const { owner, admin } = await people();
    const h = await live(owner, admin);
    expect((await post(admin, `/api/admin/listings/${h.id}/take-down`, { reason: '  ' })).status).toBe(400);
    expect((await post(admin, `/api/admin/listings/${h.id}/take-down`, { reason: 'The photos show another home' })).status).toBe(200);
    for (const path of [`/l/${h.slug}`, `/api/public/listings/${h.slug}`, h.photo]) expect((await api(null, 'GET', path)).status, path).toBe(404);
    expect((await api(null, 'GET', '/api/public/listings')).json.results).toEqual([]);
    expect((await api(null, 'GET', '/sitemap-listings.xml')).text).not.toContain(h.slug);
    expect(await get(owner, `/api/listings/${h.id}`)).toMatchObject({ status: 'rejected', reviewNote: 'The photos show another home' });
    // The owner cannot put it back without a new review.
    expect((await post(owner, `/api/listings/${h.id}/availability`, { to: 'available' })).status).toBe(409);
    await api(owner.cookie, 'PATCH', `/api/listings/${h.id}`, { summary: 'Fixed now' });
    expect((await api(null, 'GET', `/l/${h.slug}`)).status).toBe(404);
    expect((await post(owner, `/api/listings/${h.id}/submit`)).json.status).toBe('submitted');
    expect((await approve(admin.cookie, h.id)).json).toMatchObject({ status: 'published', summary: 'Fixed now' });
    expect((await api(null, 'GET', h.photo)).status).toBe(200);
  });

  it('keeps the owner’s latest version, including an edit that was waiting', async () => {
    const { owner, admin } = await people();
    const h = await live(owner, admin);
    await api(owner.cookie, 'PATCH', `/api/listings/${h.id}`, { title: 'The waiting headline' });
    const added = (await api(owner.cookie, 'POST', `/api/listings/${h.id}/photos`, JPEG)).json;
    await post(admin, `/api/admin/listings/${h.id}/take-down`, { reason: 'Reported as fake' });
    const l = await get(owner, `/api/listings/${h.id}`);
    expect(l).toMatchObject({ status: 'rejected', edit: null, title: 'The waiting headline' });
    expect(l.photos.map((p: any) => p.id)).toContain(added.id);
    expect(await get(admin, '/api/admin/queue')).toEqual([]);
  });

  it('works on approved homes only', async () => {
    const { owner, admin } = await people();
    const draft = await completeListing(owner.cookie);
    expect((await post(admin, `/api/admin/listings/${draft}/take-down`, { reason: 'No' })).status).toBe(409);
    expect((await post(admin, '/api/admin/listings/nothing/take-down', { reason: 'No' })).status).toBe(404);
    const h = await live(owner, admin, { title: 'Paused by its owner' });
    await post(owner, `/api/listings/${h.id}/availability`, { to: 'paused' }); // just before the admin pressed the button
    expect((await post(admin, `/api/admin/listings/${h.id}/take-down`, { reason: 'Fake' })).status).toBe(200);
    expect((await post(owner, `/api/listings/${h.id}/availability`, { to: 'available' })).status).toBe(409);
  });
});

describe('people', () => {
  it('blocking stops the account at once and takes its live homes offline; unblocking lets the owner open them again', async () => {
    const { owner, admin } = await people();
    const h = await live(owner, admin);
    const waiting = await completeListing(owner.cookie, { title: 'Sent just before the block' });
    await post(owner, `/api/listings/${waiting}/submit`);
    const block = (value: boolean) => post(admin, `/api/admin/users/${owner.actor.id}/blocked`, { value });
    expect((await block(true)).json).toEqual({ ok: true, paused: 1 });

    expect((await api(owner.cookie, 'GET', '/api/me')).json).toEqual({ signedIn: false });
    expect((await api(owner.cookie, 'PATCH', `/api/listings/${h.id}`, { title: 'Still in?' })).status).toBe(401);
    await expect(user('friend@example.com')).rejects.toMatchObject({ code: 'blocked' }); // signs in again
    for (const path of [`/l/${h.slug}`, h.photo]) expect((await api(null, 'GET', path)).status).toBe(404);
    // Nothing of theirs can go live meanwhile, by mistake or by a request that was already on its way.
    expect(await get(admin, '/api/admin/queue')).toEqual([]);
    const seen = await get(admin, `/api/listings/${waiting}`);
    expect((await post(admin, `/api/admin/listings/${waiting}/approve`, { revision: seen.updatedAt })).status).toBe(409);
    expect((await post(admin, `/api/listings/${h.id}/availability`, { to: 'available' })).status).toBe(409);
    expect((await get(admin, '/api/admin/listings')).results.every((r: any) => r.ownerBlocked)).toBe(true);

    expect((await block(false)).json).toEqual({ ok: true, paused: 0 });
    expect((await api(null, 'GET', `/l/${h.slug}`)).status).toBe(404);
    expect((await post(owner, `/api/listings/${h.id}/availability`, { to: 'available' })).json.status).toBe('published');
    expect((await get(admin, '/api/admin/queue')).map((q: any) => q.id)).toEqual([waiting]);
  });

  it('names and removes an admin, but never yourself, a blocked person or an unknown role', async () => {
    const { owner, admin, other } = await people();
    const role = (who: { cookie: string }, id: string, to: string) => post(who, `/api/admin/users/${id}/role`, { role: to });
    expect((await role(admin, owner.actor.id, 'admin')).status).toBe(200);
    expect((await get(owner, '/api/me')).role).toBe('admin');
    for (const id of [admin.actor.id]) expect((await role(admin, id, 'member')).status).toBe(409);
    expect((await post(admin, `/api/admin/users/${admin.actor.id}/blocked`, { value: true })).status).toBe(409);
    expect((await role(admin, other.actor.id, 'broker')).status).toBe(400); // brokers come later
    expect((await role(admin, 'nobody', 'admin')).status).toBe(404);
    await post(admin, `/api/admin/users/${other.actor.id}/blocked`, { value: true });
    expect((await role(admin, other.actor.id, 'admin')).status).toBe(409);
    expect((await post(admin, `/api/admin/users/${owner.actor.id}/blocked`, { value: true })).status).toBe(409); // an admin is removed as admin first
    expect((await role(admin, owner.actor.id, 'member')).status).toBe(200);
    expect((await api(owner.cookie, 'GET', '/api/admin/users')).status).toBe(403);
  });

  it('two admins who remove each other at the same moment leave one admin', async () => {
    const { owner, admin } = await people();
    await post(admin, `/api/admin/users/${owner.actor.id}/role`, { role: 'admin' });
    const { setRole } = await import('../src/services/users');
    const [a, b] = [{ ...admin.actor }, { ...owner.actor, role: 'admin' as const }]; // both were let in as admins
    await setRole(E, a, b.id, 'member');
    await expect(setRole(E, b, a.id, 'member')).rejects.toMatchObject({ status: 403 });
    expect((await E.DB.prepare("SELECT id FROM users WHERE role = 'admin'").all()).results).toEqual([{ id: a.id }]);
  });

  it('ADMIN_EMAILS is the way back in, after a removal and after a block', async () => {
    const { owner, admin } = await people();
    await post(admin, `/api/admin/users/${owner.actor.id}/role`, { role: 'admin' });
    await post(owner, `/api/admin/users/${admin.actor.id}/role`, { role: 'member' });
    await post(owner, `/api/admin/users/${admin.actor.id}/blocked`, { value: true });
    expect((await api(admin.cookie, 'GET', '/api/me')).json.signedIn).toBe(false);
    expect((await user('admin@example.com')).actor.role).toBe('admin');
    expect((await get(admin, '/api/me')).role).toBe('admin');
  });

  it('lists people with their homes, and finds one', async () => {
    const { owner, admin } = await people();
    await live(owner, admin);
    await api(owner.cookie, 'POST', '/api/listings', { title: 'A second one' });
    const all = await get(admin, '/api/admin/users');
    expect(all.results.map((u: any) => u.email).sort()).toEqual(['admin@example.com', 'friend@example.com', 'other@example.com']);
    expect((await get(admin, '/api/admin/users?q=asha')).results).toEqual([expect.objectContaining({ id: owner.actor.id, name: 'Asha Rao', role: 'member', blocked: false, homes: 2, live: 1 })]);
  });

  it('a blocked person who signs in with Google gets a page that says so', async () => {
    const { owner, admin } = await people();
    await post(admin, `/api/admin/users/${owner.actor.id}/blocked`, { value: true });
    const start = await api(null, 'GET', '/auth/google');
    const state = new URL(start.headers.get('location')!).searchParams.get('state');
    const claims = btoa(JSON.stringify({ iss: 'accounts.google.com', aud: 'test-client', exp: Date.now() / 1000 + 60, email: 'friend@example.com', email_verified: true, name: 'Asha' }));
    const real = globalThis.fetch;
    globalThis.fetch = (async () => Response.json({ id_token: `x.${claims}.x` })) as any;
    try {
      const back = await api(start.headers.get('set-cookie')!.split(';')[0], 'GET', `/auth/google/callback?code=c&state=${state}`);
      expect(back.status).toBe(403);
      expect(back.text).toContain('This account is blocked');
      expect(back.headers.get('set-cookie') ?? '').not.toContain('eml_session=ey');
    } finally { globalThis.fetch = real; }
  });
});

describe('history', () => {
  it('says who did what, newest first', async () => {
    const { owner, admin, other } = await people();
    const h = await live(owner, admin);
    await api(owner.cookie, 'PATCH', `/api/listings/${h.id}`, { summary: 'Changed words' });
    await post(admin, `/api/admin/listings/${h.id}/take-down`, { reason: 'Not a real home' });
    await post(admin, `/api/admin/users/${other.actor.id}/role`, { role: 'admin' });
    await post(admin, `/api/admin/users/${owner.actor.id}/blocked`, { value: true });
    const { results } = await get(admin, '/api/admin/history');
    expect(results.map((r: any) => r.action)).toEqual(['block', 'make_admin', 'take_down', 'edit_waits', 'approve', 'submit', 'add_photo', 'create']);
    expect(results[0]).toMatchObject({ who: 'admin@example.com', person: 'friend@example.com', via: 'web', home: null });
    expect(results[1]).toMatchObject({ who: 'admin@example.com', person: 'other@example.com' });
    expect(results[2]).toMatchObject({ who: 'admin@example.com', home: { title: FULL.title, slug: h.slug }, note: 'Not a real home' });
    expect(results[6]).toMatchObject({ who: 'friend@example.com', times: 3 }); // three photos in a row are one line
  });

  it('goes back in time page by page, and leaves out photos that were never stored', async () => {
    const { owner, admin } = await people();
    const id = (await api(owner.cookie, 'POST', '/api/listings', { title: 'Busy home' })).json.id;
    await E.DB.batch(Array.from({ length: 70 }, (_, i) => E.DB.prepare("INSERT INTO audit (at, actor_id, via, action, listing_id) VALUES (?, ?, 'web', ?, ?)").bind('2026-01-01', owner.actor.id, i % 2 ? 'edit' : 'confirm', id)));
    await E.DB.prepare(`INSERT INTO audit (at, actor_id, via, action, listing_id, detail) VALUES ('2026-01-01', ?, 'web', 'add_photo', ?, '{"failed":true}')`).bind(owner.actor.id, id).run();
    const one = await get(admin, '/api/admin/history');
    const two = await get(admin, `/api/admin/history?before=${one.next}`);
    expect([one.results.length, two.results.length, two.next]).toEqual([50, 21, null]); // 70 and the first one, create
    expect(two.results.at(-1).action).toBe('create');
  });

  it('still opens after a very long note', async () => {
    const { owner, admin } = await people();
    const id = await completeListing(owner.cookie);
    await post(owner, `/api/listings/${id}/submit`);
    await post(admin, `/api/admin/listings/${id}/reject`, { note: 'Please fix "this". '.repeat(200) });
    const { results } = await get(admin, '/api/admin/history');
    expect(results[0].action).toBe('reject');
    expect(results[0].note).toContain('Please fix "this".');
    await E.DB.prepare("INSERT INTO audit (at, via, action, detail) VALUES ('2026-01-01', 'system', 'tick', '{\"cut off')").run(); // a row written before notes were kept short
    expect((await get(admin, '/api/admin/history')).results).toHaveLength(5);
  });

  it('writes the role change when ADMIN_EMAILS brings someone back', async () => {
    const { owner, admin } = await people();
    await post(admin, `/api/admin/users/${owner.actor.id}/role`, { role: 'admin' });
    await post(owner, `/api/admin/users/${admin.actor.id}/role`, { role: 'member' });
    await user('admin@example.com');
    expect((await get(admin, '/api/admin/history')).results[0]).toMatchObject({ action: 'admin_restored', person: 'admin@example.com' });
  });
});
