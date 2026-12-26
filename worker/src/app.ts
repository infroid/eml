import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { clearSession, googleCallback, googleStart, requireActor, safeNext, sessionActor, setSession } from './auth';
import { type Actor, type Env, HttpError } from './env';
import { mountOAuthUi } from './oauth-ui';
import { configStatus } from './config';
import { assertAdmin } from './permissions';
import { BrowseFilters, SearchFilters } from './schemas';
import { allHomes, dailyCheck, history, takeDown } from './services/admin';
import { deleteDetails, myDetails, saveDetails } from './services/details';
import * as L from './services/listings';
import { mapOn, openMap } from './services/map';
import { later, messageStatus, myChoices, saveChoices, tellAdmins, tellDeal, tellOwner, waysOn } from './services/messages';
import { getPlan, setPlan } from './services/move-in';
import { MAX_PAPER_BYTES, addPaper, deletePaper, readPaper, sweepClosed } from './services/papers';
import { addPhoto, deletePhoto, readPhoto, updatePhoto } from './services/photos';
import { MAX_PROOF_BYTES, addProof, deleteProof, readProof } from './services/proofs';
import { act, addExisting, getRental, myRentals, partners, startRental } from './services/rentals';
import { agreementsOn } from './services/seal';
import { tick } from './services/tick';
import { checkUsage } from './services/usage';
import { safeEqual } from './util';
import { listUsers, setBlocked, setOffer, setRole, upsertUser } from './services/users';
import { browsePage, listingPage, listingText, messagePage, notFoundPage, siteText } from './views';
import SITE from '../../site/site.config.json';

export const app = new Hono<{ Bindings: Env }>();

// ---- errors, CSRF ----
app.onError((e, c) => {
  if (e instanceof HttpError) return c.json({ error: e.code, message: e.message, detail: e.detail }, e.status);
  console.error(e);
  return c.json({ error: 'internal', message: 'Something went wrong' }, 500);
});

app.use('*', async (c, next) => {
  const m = c.req.method;
  if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS' && (c.req.path.startsWith('/api/') || c.req.path.startsWith('/auth/'))) {
    const origin = c.req.header('origin');
    const same = origin ? origin === new URL(c.req.url).origin : c.req.header('x-eml') === '1';
    const bearer = c.req.header('authorization') === `Bearer ${c.env.TICK_SECRET}`; // GitHub Action, not a browser
    if (!same && !bearer) throw new HttpError(403, 'csrf', 'Cross-site request refused');
  }
  await next();
});

/** Edge cache for anonymous GETs: protects the shared 100k requests/day and 5M D1 reads/day. */
async function edgeCached(c: any, ttl: number, build: () => Promise<Response>) {
  const cache = (globalThis as any).caches?.default as Cache | undefined;
  const useCache = cache && c.env.ENVIRONMENT === 'production' && !getCookie(c, 'eml_session');
  const key = new Request(c.req.url, { method: 'GET' });
  if (useCache) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  const res = await build();
  if (res.status === 200) {
    res.headers.set('Cache-Control', `public, max-age=60, s-maxage=${ttl}`);
    if (useCache) c.executionCtx.waitUntil(cache.put(key, res.clone()));
  }
  return res;
}

const actorOr401 = (c: any) => requireActor(c, c.env) as Promise<Actor>;

/** JSON body that must be an object (JSON.parse('null') succeeds, so catching parse errors is not enough). */
async function bodyObject(c: any): Promise<Record<string, any>> {
  const b = await c.req.json().catch(() => null);
  if (typeof b !== 'object' || b === null || Array.isArray(b)) throw new HttpError(400, 'invalid_input', 'Expected a JSON object');
  return b;
}

// ---- auth ----
app.get('/auth/google', (c) => {
  const cfg = configStatus(c.env);
  if (!cfg.googleSignIn || !cfg.sessionSecret) {
    return c.html(messagePage('Sign-in is not switched on yet', 'We are still setting it up. Please try again later.'), 503);
  }
  return googleStart(c, c.env, safeNext(c.req.query('next')));
});
app.get('/auth/google/callback', async (c) => {
  try {
    return await googleCallback(c, c.env);
  } catch (e) {
    if (e instanceof HttpError && e.code === 'blocked') return c.html(messagePage('This account is blocked', `Its homes are off the site. If you think this is a mistake, write to ${SITE.contactEmail}.`), 403);
    throw e;
  }
});
app.post('/auth/logout', (c) => (clearSession(c), c.json({ ok: true })));
// Local development only: sign in as anyone without Google. Disabled everywhere else.
app.get('/auth/dev', async (c) => {
  if (c.env.ENVIRONMENT !== 'development') return c.notFound();
  const email = c.req.query('email') ?? 'dev@example.com';
  const actor = await upsertUser(c.env, email, c.req.query('name') ?? 'Dev user');
  await setSession(c, c.env, actor.id);
  return c.redirect(safeNext(c.req.query('next')));
});

mountOAuthUi(app);

app.get('/api/me', async (c) => {
  const a = await sessionActor(c, c.env);
  return c.json(a ? { signedIn: true, id: a.id, email: a.email, name: a.name, role: a.role, map: mapOn(c.env), messages: waysOn(c.env) } : { signedIn: false });
});

// Setup check: shows what is configured (yes/no only, never values). Open it after a deploy.
app.get('/api/health', async (c) => {
  let migrations = 0;
  let db = false;
  try {
    migrations = (await c.env.DB.prepare('SELECT COUNT(*) AS n FROM d1_migrations').first<{ n: number }>())?.n ?? 0;
    db = true;
  } catch {
    /* reported below */
  }
  const config = configStatus(c.env);
  c.header('Cache-Control', 'no-store');
  return c.json({ ok: db, ready: db && config.googleSignIn && config.sessionSecret, environment: c.env.ENVIRONMENT, database: { ok: db, migrations }, config }, db ? 200 : 503);
});

// ---- public ----
app.get('/api/public/listings', (c) =>
  edgeCached(c, 600, async () => {
    const f = SearchFilters.safeParse(c.req.query());
    if (!f.success) throw new HttpError(400, 'invalid_input', 'Invalid filters', f.error.issues);
    return c.json(await L.searchPublic(c.env, f.data));
  }),
);
app.get('/api/public/listings/:slug', (c) => edgeCached(c, 60, async () => c.json(await L.getPublicListing(c.env, c.req.param('slug')))));

app.get('/browse', (c) =>
  edgeCached(c, 600, async () => {
    const all = c.req.query();
    const wrong = new Set(BrowseFilters.safeParse(all).error?.issues.map((i) => i.path[0]));
    const q = Object.fromEntries(Object.entries(all).filter(([k]) => !wrong.has(k))) as Record<string, string>; // a filter we cannot read is dropped, and not shown as chosen
    const filters = BrowseFilters.parse(q);
    const on = mapOn(c.env);
    const [placed, cities] = await Promise.all([on && filters.view ? L.searchOnMap(c.env, filters) : null, L.liveCities(c.env)]);
    // An area can be empty and still be worth a look around it. Any other search without a place on the map stays a list.
    const onMap = placed && (placed.results.length || filters.box) ? placed : null;
    const r = onMap ?? (await L.searchPublic(c.env, filters));
    return c.html(browsePage(r.results, cities, q, r.hasMore, filters.page, c.env.BASE_URL, on ? { view: !!onMap, unplaced: placed?.unplaced ?? 0 } : undefined));
  }),
);
// The key for Google's map, once for every map that opens. Counted, so the free allowance is never passed.
app.post('/api/map/open', async (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(await openMap(c.env));
});
app.get('/sitemap-listings.xml', (c) =>
  edgeCached(c, 3600, async () => {
    const { results } = await c.env.DB.prepare("SELECT slug, updated_at FROM listings WHERE status = 'published' ORDER BY updated_at DESC LIMIT 5000").all<{ slug: string; updated_at: string }>();
    const base = c.env.BASE_URL;
    const urls = [`<url><loc>${base}/browse</loc></url>`, ...results.map((r) => `<url><loc>${base}/l/${encodeURIComponent(r.slug)}</loc><lastmod>${r.updated_at.slice(0, 10)}</lastmod></url>`)];
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`, {
      headers: { 'content-type': 'application/xml; charset=utf-8' },
    });
  }),
);

// For AI apps and other readers without a browser: what the site is and every open home, and a text copy of each home.
const markdown = (text: string, page?: string) =>
  new Response(text, { headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...(page ? { Link: `<${page}>; rel="canonical"` } : {}) } });
app.get('/llms.txt', (c) =>
  edgeCached(c, 600, async () => {
    const { results, hasMore } = await L.searchPublic(c.env, SearchFilters.parse({}));
    return markdown(siteText(c.env.BASE_URL, results, hasMore));
  }),
);
app.get('/l/:page{.+\\.md}', (c) =>
  edgeCached(c, 60, async () => {
    try {
      const l = await L.getPublicListing(c.env, c.req.param('page').slice(0, -3));
      return markdown(listingText(l, c.env.BASE_URL, agreementsOn(c.env)), `${c.env.BASE_URL}/l/${l.slug}`);
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return new Response('This home is not here. It may have been rented, or the link may be old.\n', { status: 404 });
      throw e;
    }
  }),
);

app.get('/l/:slug', (c) =>
  edgeCached(c, 60, async () => {
    try {
      return c.html(listingPage(await L.getPublicListing(c.env, c.req.param('slug')), c.env.BASE_URL, undefined, false, agreementsOn(c.env), mapOn(c.env) ? c.env.MAPS_KEY : undefined));
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return c.html(notFoundPage(), 404);
      throw e;
    }
  }),
);

// The owner's private look at a listing that is not live (draft, in review, paused, rented), or at an edit that waits. Never cached or indexed.
app.get('/l/:slug/preview', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('X-Robots-Tag', 'noindex');
  const actor = await sessionActor(c, c.env);
  if (!actor) return c.redirect(`/auth/google?next=${encodeURIComponent(new URL(c.req.url).pathname)}`);
  try {
    const { listing, status, edited } = await L.getPreview(c.env, actor, c.req.param('slug'));
    return c.html(listingPage(listing, c.env.BASE_URL, status, edited, false, mapOn(c.env) ? c.env.MAPS_KEY : undefined));
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return c.html(notFoundPage(), 404);
    throw e;
  }
});

app.get('/media/:listingId/:photoId', async (c) => {
  const actor = await sessionActor(c, c.env);
  const m = await readPhoto(c.env, actor, c.req.param('listingId'), c.req.param('photoId'));
  if (!m) return c.notFound();
  return new Response(m.body, {
    headers: {
      'Content-Type': m.contentType,
      'X-Content-Type-Options': 'nosniff',
      // Photo ids never change, so public photos cache for a year (keeps KV reads low). Private ones are never shared-cached.
      'Cache-Control': m.isPublic ? 'public, max-age=31536000, immutable' : 'private, no-store',
    },
  });
});

// ---- owner ----
app.get('/api/listings', async (c) => c.json(await L.myListings(c.env, await actorOr401(c))));
app.post('/api/listings', async (c) => c.json(await L.createListing(c.env, await actorOr401(c), await c.req.json().catch(() => null)), 201));
app.get('/api/listings/:id', async (c) => c.json(await L.getOwnerListing(c.env, await actorOr401(c), c.req.param('id'))));
app.patch('/api/listings/:id', async (c) => c.json(await L.updateListing(c.env, await actorOr401(c), c.req.param('id'), await c.req.json().catch(() => null), c.req.query('revision'))));
app.delete('/api/listings/:id', async (c) => c.json(await L.archiveListing(c.env, await actorOr401(c), c.req.param('id'))));
app.delete('/api/listings/:id/edit', async (c) => c.json(await L.discardEdit(c.env, await actorOr401(c), c.req.param('id'))));
app.post('/api/listings/:id/submit', async (c) => {
  const actor = await actorOr401(c), home = await L.submitListing(c.env, actor, c.req.param('id'));
  later(c.env, () => tellAdmins(c.env, actor, home.id));
  return c.json(home);
});
app.post('/api/listings/:id/confirm', async (c) => c.json(await L.confirmStillAvailable(c.env, await actorOr401(c), c.req.param('id'))));
app.post('/api/listings/:id/availability', async (c) => {
  const b = await bodyObject(c);
  if (b.to !== 'available' && b.to !== 'paused' && b.to !== 'rented') throw new HttpError(400, 'invalid_input', 'to must be available, paused or rented');
  return c.json(await L.setAvailability(c.env, await actorOr401(c), c.req.param('id'), b.to, typeof b.revision === 'string' ? b.revision : undefined));
});
app.post('/api/listings/:id/photos', async (c) => {
  const actor = await actorOr401(c);
  const len = Number(c.req.header('content-length') ?? 0);
  if (len > L.MAX_PHOTO_BYTES + 1024) throw new HttpError(413, 'too_large', 'Image is too large');
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  return c.json(await addPhoto(c.env, actor, c.req.param('id'), bytes, { room: c.req.query('room'), alt: c.req.query('alt') }), 201);
});
app.delete('/api/listings/:id/photos/:photoId', async (c) => c.json(await deletePhoto(c.env, await actorOr401(c), c.req.param('id'), c.req.param('photoId'))));
app.patch('/api/listings/:id/photos/:photoId', async (c) => {
  const b = await bodyObject(c);
  return c.json(await updatePhoto(c.env, await actorOr401(c), c.req.param('id'), c.req.param('photoId'), { room: b.room, alt: b.alt }));
});
// What tenants and owner do once an agreement is registered: the home's own list (services/move-in.ts).
app.get('/api/listings/:id/move-in', async (c) => c.json(await getPlan(c.env, await actorOr401(c), c.req.param('id'))));
app.put('/api/listings/:id/move-in', async (c) => {
  const actor = await actorOr401(c), b = await bodyObject(c);
  return c.json(await setPlan(c.env, actor, c.req.param('id'), b.steps, typeof b.revision === 'string' ? b.revision : null));
});
app.get('/api/suggest-rent', async (c) => {
  await actorOr401(c);
  const bedrooms = Number(c.req.query('bedrooms'));
  const city = c.req.query('city');
  if (!city || !Number.isInteger(bedrooms)) throw new HttpError(400, 'invalid_input', 'city and bedrooms are required');
  return c.json(await L.suggestRent(c.env, { city, bedrooms, locality: c.req.query('locality'), furnishing: c.req.query('furnishing') }));
});

// ---- agreements (web only): the people in a deal, and nobody else ----
app.use('/api/me/details', async (c, next) => (await next(), c.header('Cache-Control', 'private, no-store')));
app.use('/api/rentals/*', async (c, next) => (await next(), c.header('Cache-Control', 'private, no-store')));
app.get('/api/me/details', async (c) => c.json(await myDetails(c.env, await actorOr401(c))));
app.put('/api/me/details', async (c) => c.json(await saveDetails(c.env, await actorOr401(c), await bodyObject(c))));
app.delete('/api/me/details', async (c) => c.json(await deleteDetails(c.env, await actorOr401(c))));
app.use('/api/me/messages', async (c, next) => (await next(), c.header('Cache-Control', 'private, no-store')));
app.get('/api/me/messages', async (c) => c.json(await myChoices(c.env, await actorOr401(c))));
app.put('/api/me/messages', async (c) => c.json(await saveChoices(c.env, await actorOr401(c), await bodyObject(c))));
app.get('/api/partners', async (c) => c.json(await partners(c.env, await actorOr401(c))));
app.get('/api/rentals', async (c) => {
  const actor = await actorOr401(c);
  c.executionCtx.waitUntil(sweepClosed(c.env).catch((e) => console.error('sweep', (e as Error).message)));
  return c.json(await myRentals(c.env, actor));
});
app.post('/api/rentals', async (c) => {
  const actor = await actorOr401(c);
  return c.json(await startRental(c.env, actor, String((await bodyObject(c)).home ?? '')), 201);
});
app.post('/api/rentals/existing', async (c) => {
  const actor = await actorOr401(c);
  const added = await addExisting(c.env, actor, await bodyObject(c));
  later(c.env, () => tellDeal(c.env, actor, added.id, 'existing'));
  return c.json(added, 201);
});
app.get('/api/rentals/:id', async (c) => c.json(await getRental(c.env, await actorOr401(c), c.req.param('id'))));
app.post('/api/rentals/:id/papers', async (c) => {
  const actor = await actorOr401(c);
  if (Number(c.req.header('content-length') ?? 0) > MAX_PAPER_BYTES + 1024) throw new HttpError(413, 'too_large', `This file is over ${MAX_PAPER_BYTES / 1024 / 1024} MB`);
  return c.json(await addPaper(c.env, actor, c.req.param('id'), new Uint8Array(await c.req.arrayBuffer()), { kind: c.req.query('kind'), name: c.req.query('name') }), 201);
});
app.get('/api/rentals/:id/papers/:paperId', async (c) => {
  const p = await readPaper(c.env, await actorOr401(c), c.req.param('id'), c.req.param('paperId'));
  return new Response(p.bytes as unknown as ArrayBuffer, {
    headers: { 'Content-Type': 'application/pdf', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': `inline; filename="paper.pdf"; filename*=UTF-8''${encodeURIComponent(p.name).replace(/[()]/g, (x) => (x === '(' ? '%28' : '%29'))}` },
  });
});
app.delete('/api/rentals/:id/papers/:paperId', async (c) => {
  const actor = await actorOr401(c);
  const body = await c.req.json<any>().catch(() => null);
  return c.json(await deletePaper(c.env, actor, c.req.param('id'), c.req.param('paperId'), body?.why));
});
app.post('/api/rentals/:id/proofs', async (c) => {
  const actor = await actorOr401(c);
  if (Number(c.req.header('content-length') ?? 0) > MAX_PROOF_BYTES + 1024) throw new HttpError(413, 'too_large', `This file is over ${MAX_PROOF_BYTES / 1024 / 1024} MB`);
  return c.json(await addProof(c.env, actor, c.req.param('id'), new Uint8Array(await c.req.arrayBuffer()), c.req.query('about') ?? ''), 201);
});
app.get('/api/rentals/:id/proofs/:proofId', async (c) => {
  const p = await readProof(c.env, await actorOr401(c), c.req.param('id'), c.req.param('proofId'));
  return new Response(p.bytes as unknown as ArrayBuffer, { headers: { 'Content-Type': p.type, 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' } });
});
app.delete('/api/rentals/:id/proofs/:proofId', async (c) => c.json(await deleteProof(c.env, await actorOr401(c), c.req.param('id'), c.req.param('proofId'))));
app.post('/api/rentals/:id/:step', async (c) => {
  const actor = await actorOr401(c);
  const { id, step } = c.req.param(), after = await act(c.env, actor, id, step, await bodyObject(c));
  later(c.env, () => tellDeal(c.env, actor, id, step));
  return c.json(after);
});

// ---- admin (web only) ----
const page = (v: string | undefined) => Math.min(1000, Math.max(1, Math.floor(Number(v)) || 1));
app.get('/api/admin/queue', async (c) => c.json(await L.reviewQueue(c.env, await actorOr401(c))));
app.post('/api/admin/listings/:id/approve', async (c) => {
  const b = await bodyObject(c);
  const actor = await actorOr401(c), home = await L.approveListing(c.env, actor, c.req.param('id'), String(b.revision ?? ''));
  later(c.env, () => tellOwner(c.env, actor, home.id, 'home_approved'));
  return c.json(home);
});
app.post('/api/admin/listings/:id/reject', async (c) => {
  const b = await bodyObject(c);
  const actor = await actorOr401(c), home = await L.rejectListing(c.env, actor, c.req.param('id'), String(b.note ?? ''));
  later(c.env, () => tellOwner(c.env, actor, home.id, 'home_sent_back'));
  return c.json(home);
});
app.post('/api/admin/listings/:id/take-down', async (c) => {
  const b = await bodyObject(c);
  const actor = await actorOr401(c), id = c.req.param('id'), done = await takeDown(c.env, actor, id, String(b.reason ?? ''));
  later(c.env, () => tellOwner(c.env, actor, id, 'home_sent_back'));
  return c.json(done);
});
app.get('/api/admin/listings', async (c) => c.json(await allHomes(c.env, await actorOr401(c), { q: c.req.query('q'), page: page(c.req.query('page')) })));
app.get('/api/admin/users', async (c) => c.json(await listUsers(c.env, await actorOr401(c), { q: c.req.query('q'), page: page(c.req.query('page')) })));
app.post('/api/admin/users/:id/blocked', async (c) => {
  const actor = await actorOr401(c);
  const b = await bodyObject(c);
  if (typeof b.value !== 'boolean') throw new HttpError(400, 'invalid_input', 'value must be true or false');
  return c.json(await setBlocked(c.env, actor, c.req.param('id'), b.value));
});
app.post('/api/admin/users/:id/role', async (c) => {
  const actor = await actorOr401(c);
  const b = await bodyObject(c);
  if (b.role !== 'admin' && b.role !== 'broker' && b.role !== 'member') throw new HttpError(400, 'invalid_input', 'role must be admin, broker or member');
  return c.json(await setRole(c.env, actor, c.req.param('id'), b.role));
});
app.put('/api/admin/users/:id/offer', async (c) => c.json(await setOffer(c.env, await actorOr401(c), c.req.param('id'), await bodyObject(c))));
app.get('/api/admin/history', async (c) => c.json(await history(c.env, await actorOr401(c), Number(c.req.query('before')) || undefined)));
app.get('/api/admin/check', async (c) => c.json(await dailyCheck(c.env, await actorOr401(c))));
app.get('/api/admin/messages', async (c) => c.json(await messageStatus(c.env, await actorOr401(c))));
app.get('/api/admin/usage', async (c) => {
  assertAdmin(await actorOr401(c));
  return c.json(await checkUsage(c.env));
});

// ---- daily tick (GitHub Action) ----
app.post('/api/tick', async (c) => {
  const given = c.req.header('authorization') ?? '';
  const want = `Bearer ${c.env.TICK_SECRET}`;
  if (!c.env.TICK_SECRET || !safeEqual(given, want)) {
    throw new HttpError(401, 'unauthorized', 'Bad tick secret');
  }
  return c.json(await tick(c.env));
});

// Anything else is the static site (Pages ASSETS), so easymylease.in keeps working as before.
app.notFound((c) => (c.env.ASSETS ? c.env.ASSETS.fetch(c.req.raw) : c.json({ error: 'not_found' }, 404)));
