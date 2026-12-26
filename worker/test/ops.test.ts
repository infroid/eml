import { describe, expect, it } from 'vitest';
import { applyMigrations, splitSql } from '../src/services/migrate';
import { MAX_UPLOADS_PER_OWNER_PER_DAY } from '../src/services/photos';
import { E, JPEG, api, approve, completeListing, user } from './helpers';

declare const __MIGRATIONS__: { name: string; sql: string }[];

describe('self-migrating schema', () => {
  it('splits statements and ignores comments', () => {
    expect(splitSql('-- hi\nCREATE TABLE a (x INTEGER); -- tail\nCREATE INDEX i ON a (x);\n')).toEqual(['CREATE TABLE a (x INTEGER)', 'CREATE INDEX i ON a (x)']);
  });

  it('every embedded migration splits into statements D1 accepts, and is already recorded', async () => {
    for (const m of __MIGRATIONS__) expect(splitSql(m.sql).length).toBeGreaterThan(0);
    expect(await applyMigrations(E.DB, __MIGRATIONS__)).toEqual([]); // nothing left to apply
  });

  it('applies a new migration once, atomically, even when two instances race', async () => {
    const m = { name: '9999_test.sql', sql: 'CREATE TABLE t_mig (x INTEGER);\nINSERT INTO t_mig VALUES (1);' };
    const [a, b] = await Promise.all([applyMigrations(E.DB, [m]), applyMigrations(E.DB, [m])]);
    expect(a.length + b.length).toBe(1);
    expect((await E.DB.prepare('SELECT COUNT(*) AS n FROM t_mig').first<{ n: number }>())?.n).toBe(1);
    expect(await applyMigrations(E.DB, [m])).toEqual([]);
    // a broken migration changes nothing and is not recorded
    await expect(applyMigrations(E.DB, [{ name: '9998_bad.sql', sql: 'CREATE TABLE t_ok (x INTEGER);\nSELECT * FROM nope;' }])).rejects.toThrow();
    expect(await E.DB.prepare("SELECT name FROM sqlite_master WHERE name = 't_ok'").first()).toBeNull();
    await E.DB.batch([E.DB.prepare('DROP TABLE t_mig'), E.DB.prepare("DELETE FROM d1_migrations WHERE name IN ('9999_test.sql', '9998_bad.sql')")]);
  });
});

describe('health and discovery', () => {
  it('health reports yes/no per setting and never a value', async () => {
    const r = await api(null, 'GET', '/api/health');
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ ok: true, ready: true, database: { ok: true }, config: { googleSignIn: true, sessionSecret: true, tickSecret: true, usageCheck: false } });
    expect(r.text).not.toContain('test-session-secret');
    expect(r.text).not.toContain('test-secret');
  });

  it('public pages carry the logo, its accessible name and the icon links', async () => {
    const { text } = await api(null, 'GET', '/browse');
    expect(text).toMatch(/<a class="brand" href="\/" aria-label="EaseMyLease home"><svg class="eml-logo" viewBox="[^"]+" aria-hidden="true">/);
    expect(text).not.toMatch(/fill="#(06303a|5f98a5)"/i); // colours come from CSS, so evening works
    expect(text).toMatch(/href="\/eml\.css\?v=[0-9a-f]{10}"/);
    for (const f of ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'site.webmanifest']) expect(text).toContain(`href="/icons/${f}"`);
  });

  it('an empty search says what to do: change the filters, or come back when there are none', async () => {
    const all = (await api(null, 'GET', '/browse?city=&max_rent=')).text;
    expect(all).toContain('Nothing is open yet');
    expect(all).not.toContain('Clear the search');
    expect((await api(null, 'GET', '/browse?max_rent=20000')).text).toContain('Clear the search');
  });

  it('sitemap lists only live listings', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    const slug = (await api(f.cookie, 'GET', `/api/listings/${id}`)).json.slug;
    expect((await api(null, 'GET', '/sitemap-listings.xml')).text).not.toContain(slug);
    await approve(admin.cookie, id);
    const r = await api(null, 'GET', '/sitemap-listings.xml');
    expect(r.headers.get('content-type')).toContain('xml');
    expect(r.text).toContain(`/l/${slug}`);
    expect(r.text).toContain('/browse');
  });
});

describe('review path for imported listings', () => {
  it('a never-approved rented listing can be submitted for review; nothing goes public until approval', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await E.DB.prepare("UPDATE listings SET status = 'rented', published_at = NULL WHERE id = ?").bind(id).run();
    expect((await api(f.cookie, 'POST', `/api/listings/${id}/availability`, { to: 'available' })).status).toBe(409); // no skipping review
    expect((await api(null, 'GET', '/api/public/listings')).json.results).toHaveLength(0);
    expect((await api(f.cookie, 'POST', `/api/listings/${id}/submit`)).json.status).toBe('submitted');
    expect((await api(null, 'GET', '/api/public/listings')).json.results).toHaveLength(0);
    expect((await approve(admin.cookie, id)).status).toBe(200);
    expect((await api(null, 'GET', '/api/public/listings')).json.results).toHaveLength(1);
  });
});

describe('owner preview and full listing page', () => {
  it('shows a rented listing in full to its owner and the admin only', async () => {
    const f = await user('friend@example.com');
    const other = await user('other@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    const extra = { rental: { lockInMonths: 0 }, unit: { superBuiltUpAreaSqft: 1287, furnishingItems: ['Sofa <b>bed</b>'] }, project: { developer: 'Test Builders', reraNumber: 'P123' }, nearby: [{ name: 'Metro', distanceKm: 2, travelMinutes: 6 }], sitePage: '/test-home/' };
    await E.DB.prepare("UPDATE listings SET slug = 'my-flat', status = 'rented', data = json_patch(data, ?) WHERE id = ?").bind(JSON.stringify(extra), id).run();

    expect((await api(null, 'GET', '/l/my-flat')).status).toBe(404); // not public
    expect((await api(null, 'GET', '/l/my-flat/preview')).status).toBe(302); // sign in first
    expect((await api(other.cookie, 'GET', '/l/my-flat/preview')).status).toBe(404);
    expect((await api(admin.cookie, 'GET', '/l/my-flat/preview')).status).toBe(200);
    const mine = await api(f.cookie, 'GET', '/l/my-flat/preview');
    expect(mine.headers.get('cache-control')).toBe('private, no-store');
    for (const t of ['<dt>Lock-in</dt><dd>None</dd>', 'marked rented', '1,287 sq ft', 'Test Builders', 'P123', 'Metro', '6 min, 2 km', 'href="/test-home/"', 'Sofa &#60;b&#62;bed']) expect(mine.text).toContain(t);
    for (const t of ['+919800000001', 'B-502', 'Key with security']) expect(mine.text).not.toContain(t); // looks exactly as tenants would see it
  });

  it('keeps imported details when the owner edits, and ignores an off-site guide link', async () => {
    const f = await user('friend@example.com');
    const id = await completeListing(f.cookie);
    await E.DB.prepare('UPDATE listings SET data = json_patch(data, ?) WHERE id = ?').bind(JSON.stringify({ project: { developer: 'Test Builders' }, sitePage: '//evil.example/' }), id).run();
    const r = await api(f.cookie, 'PATCH', `/api/listings/${id}`, { highlights: ['New'] });
    expect(r.json.project.developer).toBe('Test Builders');
    expect((await api(f.cookie, 'GET', `/l/${r.json.slug}/preview`)).text).not.toContain('evil.example');
  });
});

describe('housekeeping', () => {
  it('the daily check reports a home nobody confirmed and leaves it live', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const fresh = await completeListing(f.cookie);
    const stale = await completeListing(f.cookie, { title: 'Another flat for rent here' });
    for (const id of [fresh, stale]) {
      await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
      await approve(admin.cookie, id);
    }
    expect((await api(admin.cookie, 'GET', '/api/admin/check')).json).toEqual({ lastRun: null, overdue: [] });
    const since = new Date(Date.now() - 60 * 86400000).toISOString();
    await E.DB.prepare('UPDATE listings SET last_confirmed_at = ? WHERE id = ?').bind(since, stale).run();
    const t = await api(null, 'POST', '/api/tick', undefined, { Authorization: 'Bearer test-tick-secret' });
    expect(t.json.confirmDue.map((x: any) => x.title)).toEqual(['Another flat for rent here']);
    expect(JSON.stringify(t.json)).not.toContain('@'); // it goes to a GitHub job: no owner's address
    expect((await api(f.cookie, 'GET', `/api/listings/${stale}`)).json.status).toBe('published');
    expect((await api(null, 'GET', '/api/public/listings')).json.results).toHaveLength(2);
    const seen = (await api(admin.cookie, 'GET', '/api/admin/check')).json;
    expect(Date.parse(seen.lastRun)).toBeGreaterThan(Date.now() - 60000);
    expect(seen.overdue).toEqual([expect.objectContaining({ id: stale, title: 'Another flat for rent here', email: 'friend@example.com', since })]);
    await api(f.cookie, 'POST', `/api/listings/${stale}/confirm`);
    expect((await api(admin.cookie, 'GET', '/api/admin/check')).json.overdue).toEqual([]);
  });

  it('two uploads racing for the last slot cannot both take it; an unknown photo id leaves a live listing live', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    await approve(admin.cookie, id);
    // approval and its audit row land together
    expect((await E.DB.prepare("SELECT COUNT(*) AS n FROM audit WHERE action = 'approve' AND listing_id = ?").bind(id).first<{ n: number }>())?.n).toBe(1);
    // a retag of a photo that does not exist is a 404 and starts no review
    expect((await api(f.cookie, 'PATCH', `/api/listings/${id}/photos/not-a-photo`, { room: 'kitchen' })).status).toBe(404);
    expect((await api(f.cookie, 'GET', `/api/listings/${id}`)).json.edit).toBeNull();
    // only one slot left for this owner
    const left = 1;
    const used = (await E.DB.prepare("SELECT COUNT(*) AS n FROM audit WHERE action = 'add_photo' AND actor_id = ?").bind(f.actor.id).first<{ n: number }>())!.n;
    await E.DB.batch(
      Array.from({ length: MAX_UPLOADS_PER_OWNER_PER_DAY - used - left }, () =>
        E.DB.prepare("INSERT INTO audit (at, actor_id, via, action, listing_id) VALUES (?,?,'web','add_photo',?)").bind(new Date().toISOString(), f.actor.id, id),
      ),
    );
    const [x, y] = await Promise.all([api(f.cookie, 'POST', `/api/listings/${id}/photos`, JPEG), api(f.cookie, 'POST', `/api/listings/${id}/photos`, JPEG)]);
    expect([x.status, y.status].sort()).toEqual([201, 429]);
  });

  it('caps photo uploads per owner per day (KV write budget)', async () => {
    const f = await user('friend@example.com');
    const c = await api(f.cookie, 'POST', '/api/listings', { title: 'Upload cap flat here' });
    const when = new Date().toISOString();
    await E.DB.batch(
      Array.from({ length: MAX_UPLOADS_PER_OWNER_PER_DAY }, () =>
        E.DB.prepare("INSERT INTO audit (at, actor_id, via, action, listing_id) VALUES (?,?,'web','add_photo',?)").bind(when, f.actor.id, c.json.id),
      ),
    );
    const r = await api(f.cookie, 'POST', `/api/listings/${c.json.id}/photos`, JPEG);
    expect(r.status).toBe(429);
    expect(r.json.error).toBe('quota');
  });
});
