import { describe, expect, it } from 'vitest';
import { E, FULL, JPEG, api, approve, completeListing, user } from './helpers';

describe('permissions', () => {
  it('invite-only: a stranger can sign in but not create', async () => {
    const s = await user('stranger@example.com');
    const r = await api(s.cookie, 'POST', '/api/listings', { title: 'My flat for rent' });
    expect(r.status).toBe(403);
    expect(r.json.error).toBe('invite_only');
  });

  it('allowed e-mail can create; admin can create', async () => {
    const f = await user('friend@example.com');
    expect((await api(f.cookie, 'POST', '/api/listings', { title: 'Friend flat here' })).status).toBe(201);
    const a = await user('admin@example.com');
    expect(a.actor.role).toBe('admin');
  });

  it('needs sign-in and rejects cross-site writes', async () => {
    expect((await api(null, 'GET', '/api/listings')).status).toBe(401);
    const f = await user('friend@example.com');
    const r = await api(f.cookie, 'POST', '/api/listings', { title: 'Evil cross site' }, { Origin: 'https://evil.example' });
    expect(r.status).toBe(403);
  });

  it("owners cannot see or edit each other's listings (404, not 403)", async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    await api(admin.cookie, 'POST', '/api/admin/users/' + (await user('other@example.com')).actor.id + '/can-list', { value: true });
    const other = await user('other@example.com');
    const id = await completeListing(f.cookie);
    expect((await api(other.cookie, 'GET', `/api/listings/${id}`)).status).toBe(404);
    expect((await api(other.cookie, 'PATCH', `/api/listings/${id}`, { title: 'Hijacked title' })).status).toBe(404);
    expect((await api(other.cookie, 'POST', `/api/listings/${id}/photos`, JPEG)).status).toBe(404);
    expect((await api(f.cookie, 'GET', `/api/listings/${id}`)).status).toBe(200);
  });

  it('non-admins cannot approve, reject, list users or read usage', async () => {
    const f = await user('friend@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    for (const [m, p] of [['POST', `/api/admin/listings/${id}/approve`], ['POST', `/api/admin/listings/${id}/reject`], ['GET', '/api/admin/queue'], ['GET', '/api/admin/users'], ['GET', '/api/admin/usage']]) {
      expect((await api(f.cookie, m, p, m === 'POST' ? { note: 'x', revision: 'x' } : undefined)).status, p).toBe(403);
    }
  });
});

describe('listing lifecycle', () => {
  it('draft -> submit needs complete data -> admin approves -> public', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const c = await api(f.cookie, 'POST', '/api/listings', { title: 'Thin draft listing' });
    const early = await api(f.cookie, 'POST', `/api/listings/${c.json.id}/submit`);
    expect(early.status).toBe(400);
    expect(early.json.detail.missing).toContain('rental.expectedRent');

    const id = await completeListing(f.cookie);
    expect((await api(null, 'GET', '/api/public/listings')).json.results.find((r: any) => r.title === FULL.title)).toBeUndefined();
    const sub = await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    expect(sub.json.status).toBe('submitted');
    // still invisible to the public while in review
    expect((await api(null, 'GET', `/api/public/listings/${sub.json.slug}`)).status).toBe(404);
    const queue = await api(admin.cookie, 'GET', '/api/admin/queue');
    expect(queue.json.map((q: any) => q.id)).toContain(id);
    const ap = await approve(admin.cookie, id);
    expect(ap.json.status).toBe('published');
    const pub = await api(null, 'GET', `/api/public/listings/${sub.json.slug}`);
    expect(pub.status).toBe(200);
    expect(pub.json.title).toBe(FULL.title);
  });

  it('public views never leak phone, flat number or notes; phone appears only when the owner opts in', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    const slug = (await api(f.cookie, 'GET', `/api/listings/${id}`)).json.slug;
    await approve(admin.cookie, id);
    const secret = ['B-502', '9800000001', 'Key with security'];
    for (const path of [`/api/public/listings/${slug}`, '/api/public/listings', `/l/${slug}`, '/browse']) {
      const r = await api(null, 'GET', path);
      for (const s of secret) expect(r.text, `${path} leaked ${s}`).not.toContain(s);
    }
    await api(f.cookie, 'PATCH', `/api/listings/${id}`, { contact: { publishPhone: true } }); // material: back to review
    expect((await api(null, 'GET', `/api/public/listings/${slug}`)).status).toBe(404);
    await approve(admin.cookie, id);
    const pub = await api(null, 'GET', `/api/public/listings/${slug}`);
    expect(pub.json.contact.phone).toBe('+919800000001');
    expect(pub.text).not.toContain('B-502');
    expect((await api(null, 'GET', `/l/${slug}`)).text).toContain('tel:+919800000001');
  });

  it('rent changes are instant on a live listing; content changes go back to review', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    await approve(admin.cookie, id);
    const rent = await api(f.cookie, 'PATCH', `/api/listings/${id}`, { rental: { expectedRent: 28000 } });
    expect(rent.json.status).toBe('published');
    const title = await api(f.cookie, 'PATCH', `/api/listings/${id}`, { title: 'A brand new headline' });
    expect(title.json.status).toBe('submitted');
  });

  it('pause / rented / reopen work without review, but never publish an unapproved listing', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    expect((await api(f.cookie, 'POST', `/api/listings/${id}/availability`, { to: 'available' })).status).toBe(409);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    expect((await api(f.cookie, 'POST', `/api/listings/${id}/availability`, { to: 'available' })).status).toBe(409);
    await approve(admin.cookie, id);
    expect((await api(f.cookie, 'POST', `/api/listings/${id}/availability`, { to: 'rented' })).json.status).toBe('rented');
    expect((await api(f.cookie, 'POST', `/api/listings/${id}/availability`, { to: 'available' })).json.status).toBe('published');
  });

  it('reject needs a note and the owner sees it', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    expect((await api(admin.cookie, 'POST', `/api/admin/listings/${id}/reject`, { note: ' ' })).status).toBe(400);
    await api(admin.cookie, 'POST', `/api/admin/listings/${id}/reject`, { note: 'Add a clearer kitchen photo' });
    const l = await api(f.cookie, 'GET', `/api/listings/${id}`);
    expect(l.json.status).toBe('rejected');
    expect(l.json.reviewNote).toBe('Add a clearer kitchen photo');
  });

  it('rejects unknown fields and bad values', async () => {
    const f = await user('friend@example.com');
    const c = await api(f.cookie, 'POST', '/api/listings', { title: 'Typo field flat', rentt: 5 });
    expect(c.status).toBe(400);
    const ok = await api(f.cookie, 'POST', '/api/listings', { title: 'Good flat title' });
    const bad = await api(f.cookie, 'PATCH', `/api/listings/${ok.json.id}`, { rental: { availableFrom: 'tomorrow' } });
    expect(bad.status).toBe(400);
  });

  it('30-day confirmation is flagged by tick, which needs its secret', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    await approve(admin.cookie, id);
    const { E } = await import('./helpers');
    await E.DB.prepare('UPDATE listings SET last_confirmed_at = ? WHERE id = ?').bind(new Date(Date.now() - 31 * 86400000).toISOString(), id).run();
    expect((await api(null, 'POST', '/api/tick')).status).toBe(401);
    const t = await api(null, 'POST', '/api/tick', undefined, { Authorization: 'Bearer test-tick-secret' });
    expect(t.status).toBe(200);
    expect(t.json.confirmDue.map((x: any) => x.slug)).toContain((await api(f.cookie, 'GET', `/api/listings/${id}`)).json.slug);
    expect(t.json.usage.configured).toBe(false);
    expect((await api(f.cookie, 'GET', `/api/listings/${id}`)).json.confirmDue).toBe(true);
    await api(f.cookie, 'POST', `/api/listings/${id}/confirm`);
    expect((await api(f.cookie, 'GET', `/api/listings/${id}`)).json.confirmDue).toBe(false);
  });
});

describe('photos', () => {
  it('stores in KV, serves publicly only once live, validates type and size', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    const l = (await api(f.cookie, 'GET', `/api/listings/${id}`)).json;
    const url = l.photos[0].url;
    expect((await api(null, 'GET', url)).status).toBe(404); // draft: private
    expect((await api(f.cookie, 'GET', url)).status).toBe(200);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    await approve(admin.cookie, id);
    const pub = await api(null, 'GET', url);
    expect(pub.status).toBe(200);
    expect(pub.headers.get('cache-control')).toContain('immutable');
    expect((await api(f.cookie, 'POST', `/api/listings/${id}/photos`, new Uint8Array(40).fill(65))).status).toBe(400);
    const big = new Uint8Array(2 * 1024 * 1024 + 10); big.set(JPEG);
    expect((await api(f.cookie, 'POST', `/api/listings/${id}/photos`, big)).status).toBe(413);
    expect((await api(f.cookie, 'DELETE', `/api/listings/${id}/photos/${l.photos[0].id}`)).status).toBe(200);
    expect((await api(null, 'GET', url)).status).toBe(404);
  });
});

describe('rent suggestion', () => {
  it('uses comparables and says when there are none', async () => {
    const f = await user('friend@example.com');
    const none = await api(f.cookie, 'GET', '/api/suggest-rent?city=Nowhere&bedrooms=2');
    expect(none.json.count).toBe(0);
    expect(none.json.confidence).toBe('none');
  });
});

describe('photo tags', () => {
  it('owner can tag a photo, others cannot', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    const l = (await api(f.cookie, 'GET', `/api/listings/${id}`)).json;
    expect((await api(f.cookie, 'PATCH', `/api/listings/${id}/photos/${l.photos[0].id}`, { room: 'kitchen' })).status).toBe(200);
    expect((await api(f.cookie, 'GET', `/api/listings/${id}`)).json.photos[0].room).toBe('kitchen');
    expect((await api(admin.cookie, 'GET', `/api/listings/${id}`)).status).toBe(200); // admin may see all
    const o = await user('other@example.com');
    expect((await api(o.cookie, 'PATCH', `/api/listings/${id}/photos/${l.photos[0].id}`, { room: 'view' })).status).toBe(404);
  });
});

describe('usage check', () => {
  it('reports "not configured" without a token and parses account-wide numbers with one', async () => {
    const { checkUsage } = await import('../src/services/usage');
    const { E } = await import('./helpers');
    expect((await checkUsage(E)).configured).toBe(false);
    const real = globalThis.fetch;
    globalThis.fetch = (async (_u: any, init: any) => {
      const q = JSON.parse(init.body).query as string;
      const acct = q.includes('workersInvocationsAdaptive') ? { workersInvocationsAdaptive: [{ sum: { requests: 80_000 } }] }
        : q.includes('rowsRead') ? { d1AnalyticsAdaptiveGroups: [{ sum: { rowsRead: 1_000_000 } }] }
        : q.includes('rowsWritten') ? { d1AnalyticsAdaptiveGroups: [{ sum: { rowsWritten: 100_001 } }] }
        : { kvOperationsAdaptiveGroups: [{ sum: { requests: 10 } }] };
      return new Response(JSON.stringify({ data: { viewer: { accounts: [acct] } } }));
    }) as any;
    try {
      const u: any = await checkUsage({ ...E, CF_API_TOKEN: 't', CF_ACCOUNT_ID: 'a' });
      const by = Object.fromEntries(u.lines.map((l: any) => [l.metric, l]));
      expect(by.workerRequests).toMatchObject({ used: 80_000, status: 'warn', pct: 80 });
      expect(by.d1RowsRead.status).toBe('ok');
      expect(by.d1RowsWritten.status).toBe('over');
      expect(u.worst).toBe('over');
      expect(u.ok).toBe(false);
    } finally {
      globalThis.fetch = real;
    }
  });
});


describe('review hardening', () => {
  it('approval is bound to the revision the admin saw', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    const seen = (await api(admin.cookie, 'GET', '/api/admin/queue')).json.find((q: any) => q.id === id);
    // owner swaps the phone opt-in after the admin opened the queue
    await new Promise((r) => setTimeout(r, 5));
    await api(f.cookie, 'PATCH', `/api/listings/${id}`, { contact: { publishPhone: true } });
    const stale = await api(admin.cookie, 'POST', `/api/admin/listings/${id}/approve`, { revision: seen.updatedAt });
    expect(stale.status).toBe(409);
    expect(stale.json.error).toBe('changed');
    expect((await api(admin.cookie, 'POST', `/api/admin/listings/${id}/approve`, {})).status).toBe(400); // revision required
    expect((await approve(admin.cookie, id)).json.status).toBe('published'); // fresh revision works
  });

  it('deleting or retagging a photo sends a live listing back to review', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    await approve(admin.cookie, id);
    const l = (await api(f.cookie, 'GET', `/api/listings/${id}`)).json;
    await api(f.cookie, 'PATCH', `/api/listings/${id}/photos/${l.photos[0].id}`, { alt: 'New public text' });
    expect((await api(f.cookie, 'GET', `/api/listings/${id}`)).json.status).toBe('submitted');
    await approve(admin.cookie, id);
    await api(f.cookie, 'DELETE', `/api/listings/${id}/photos/${l.photos[1].id}`);
    expect((await api(f.cookie, 'GET', `/api/listings/${id}`)).json.status).toBe('submitted');
  });

  it('a rent-only edit keeps imported location columns and stays live', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    await approve(admin.cookie, id);
    const { E } = await import('./helpers');
    await E.DB.prepare("UPDATE listings SET data = json_remove(data, '$.location') WHERE id = ?").bind(id).run(); // like an imported row
    const r = await api(f.cookie, 'PATCH', `/api/listings/${id}`, { rental: { expectedRent: 29000 } });
    expect(r.json.status).toBe('published');
    expect(r.json.location.city).toBe('Pune');
    expect((await api(null, 'GET', '/api/public/listings?city=Pune')).json.results).toHaveLength(1);
    const cleared = await api(f.cookie, 'PATCH', `/api/listings/${id}`, { location: { society: null } });
    expect(cleared.json.location.society).toBeNull();
  });

  it('blank search fields mean no filter', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    await approve(admin.cookie, id);
    expect((await api(null, 'GET', '/api/public/listings?city=Pune&bedrooms=&max_rent=')).json.results).toHaveLength(1);
    expect((await api(null, 'GET', '/browse?city=Pune&bedrooms=&max_rent=')).text).toContain(FULL.title);
    // A filter that makes no sense is dropped; the others still count.
    const odd = (await api(null, 'GET', '/browse?city=Goa&sort=unknown')).text;
    expect(odd).toContain('Homes in Goa');
    expect(odd).not.toContain(FULL.title);
  });

  it('clearing May list survives the next sign-in, even for an ALLOWED_EMAILS address', async () => {
    const admin = await user('admin@example.com');
    const f = await user('friend@example.com');
    expect(f.actor.canList).toBe(true);
    await api(admin.cookie, 'POST', `/api/admin/users/${f.actor.id}/can-list`, { value: false });
    const again = await user('friend@example.com'); // signs in again
    expect(again.actor.canList).toBe(false);
    expect((await api(again.cookie, 'POST', '/api/listings', { title: 'Revoked still creates?' })).status).toBe(403);
  });

  it('safeNext, malformed cookies, null bodies, private photo caching', async () => {
    const { safeNext } = await import('../src/auth');
    expect(safeNext('/authorize?client_id=x&state=y')).toBe('/authorize?client_id=x&state=y');
    for (const bad of ['/\t/example.invalid', '//example.invalid', 'https://example.invalid', '/\\evil', '/a\nb']) expect(safeNext(bad)).toBe('/app/');
    const me = await api('eml_session=abc.!', 'GET', '/api/me');
    expect(me.status).toBe(200);
    expect(me.json.signedIn).toBe(false);
    const f = await user('friend@example.com');
    const id = await completeListing(f.cookie);
    expect((await api(f.cookie, 'POST', `/api/listings/${id}/availability`, null as any)).status).toBe(400);
    const photo = (await api(f.cookie, 'GET', `/api/listings/${id}`)).json.photos[0].url;
    expect((await api(f.cookie, 'GET', photo)).headers.get('cache-control')).toBe('private, no-store');
  });
});

describe('undo in the owner app', () => {
  it('is refused once something newer happened to the listing', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    await approve(admin.cookie, id);
    const tick = () => new Promise((r) => setTimeout(r, 5)); // revisions are times in ms
    const move = async (to: string, revision?: string) => (await tick(), api(f.cookie, 'POST', `/api/listings/${id}/availability`, { to, revision }));
    const rent = async (n: number, revision = '') => (await tick(), api(f.cookie, 'PATCH', `/api/listings/${id}?revision=${encodeURIComponent(revision)}`, { rental: { expectedRent: n } }));
    // Paused, then marked rented elsewhere: undoing the pause must not put the home back on the site.
    const paused = (await move('paused')).json;
    const rented = (await move('rented')).json;
    expect((await move('available', paused.updatedAt)).status).toBe(409);
    expect((await api(f.cookie, 'GET', `/api/listings/${id}`)).json.status).toBe('rented');
    expect((await move('available', rented.updatedAt)).json.status).toBe('published');
    // The same for the rent.
    const first = (await rent(40000)).json;
    const second = (await rent(42000)).json;
    expect((await rent(30000, first.updatedAt)).status).toBe(409);
    expect((await rent(40000, second.updatedAt)).json.rental.expectedRent).toBe(40000);
    // The first change is made on the version the owner sees, so its undo knows what it replaced.
    expect((await move('paused', first.updatedAt)).status).toBe(409);
  });
});

describe('browse', () => {
  it('gives the size and the monthly cost of each home, and sorts by them', async () => {
    const [o, a] = [await user('friend@example.com'), await user('admin@example.com')];
    const add = async (title: string, unit: object, rental: object) => {
      const id = await completeListing(o.cookie, { title, location: { city: 'Sortville', locality: 'Baner' }, unit: { ...FULL.unit, ...unit }, rental: { ...FULL.rental, ...rental } });
      await api(o.cookie, 'POST', `/api/listings/${id}/submit`);
      expect((await approve(a.cookie, id)).status).toBe(200);
    };
    await add('Small and cheap', { carpetAreaSqft: 400 }, { expectedRent: 20000 });
    await add('Large, maintenance on top', { carpetAreaSqft: 1000 }, { expectedRent: 30000, maintenanceMonthly: 3000 });
    await add('Largest, maintenance included', { carpetAreaSqft: 1100 }, { expectedRent: 50000, maintenanceIncluded: true, maintenanceMonthly: 5000 });
    const search = async (sort: string) => (await api(null, 'GET', `/api/public/listings?city=Sortville&sort=${sort}`)).json.results;
    const titles = async (sort: string) => (await search(sort)).map((r: any) => r.title.split(/[ ,]/)[0]);
    expect((await search('rent')).map((r: any) => [r.area, r.areaKind, r.monthly])).toEqual([[400, 'carpet', 20000], [1000, 'carpet', 33000], [1100, 'carpet', 50000]]);
    expect(await titles('size')).toEqual(['Largest', 'Large', 'Small']);
    expect(await titles('space')).toEqual(['Large', 'Largest', 'Small']);
    expect(await titles('rent&max_rent=32500')).toEqual(['Small']); // the limit counts maintenance too, like the cards
    expect((await api(null, 'GET', '/browse?city=Sortville&sort=space')).text).toContain('aria-current="true"');
  });

  it('offers every city with a live home, not only those on this page', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie, { location: { city: 'Nashik', locality: 'College Road' } });
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    await approve(admin.cookie, id);
    expect((await api(null, 'GET', '/browse?city=Goa')).text).toContain('<option value="Nashik">Nashik</option>');
  });

  it('offers every city with a live home, past the first hundred', async () => {
    const f = await user('friend@example.com');
    await E.DB.batch(
      Array.from({ length: 120 }, (_, i) => {
        const n = String(i).padStart(3, '0');
        return E.DB.prepare(
          "INSERT INTO listings (id, owner_id, slug, status, city, title, created_at, updated_at, published_at) VALUES (?, ?, ?, 'published', ?, 'Many cities home', ?, ?, ?)",
        ).bind(`city-${n}`, f.actor.id, `city-${n}`, `Town ${n}`, '2026-01-01', '2026-01-01', '2026-01-01');
      }),
    );
    expect((await api(null, 'GET', '/browse')).text).toContain('<option value="Town 119">Town 119</option>');
  });
});

describe('contact method', () => {
  it('needs a published phone or a portal link to submit', async () => {
    const f = await user('friend@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'PATCH', `/api/listings/${id}`, { portalLinks: [] });
    const r = await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    expect(r.status).toBe(400);
    expect(r.json.detail.missing.join()).toContain('contact method');
    await api(f.cookie, 'PATCH', `/api/listings/${id}`, { contact: { publishPhone: true } });
    expect((await api(f.cookie, 'POST', `/api/listings/${id}/submit`)).status).toBe(200);
  });
});
