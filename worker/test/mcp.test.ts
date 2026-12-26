import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { b64url } from '../src/util';
import { allHomes, dailyCheck, history, takeDown } from '../src/services/admin';
import { approveListing, rejectListing, reviewQueue, waitingHomes } from '../src/services/listings';
import { listUsers, setBlocked, setRole } from '../src/services/users';
import { E, FULL, JPEG, api, approve as approveHome, completeListing, user } from './helpers';

const BASE = 'https://eml.test';
const fetchApp = (req: Request) => (exports as any).default.fetch(req) as Promise<Response>;
const REDIRECT = 'https://client.example/callback';

/** Full OAuth 2.1 + PKCE dance, as an MCP client would do it, signed in via the web session cookie. */
async function mcpToken(cookie: string, scope: string, review = true) {
  const reg = await (await fetchApp(new Request(`${BASE}/oauth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_name: 'Test AI', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }),
  }))).json<any>();
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const q = new URLSearchParams({ response_type: 'code', client_id: reg.client_id, redirect_uri: REDIRECT, scope, state: 'xyz', code_challenge: challenge, code_challenge_method: 'S256', resource: `${BASE}/mcp` });
  const page = await fetchApp(new Request(`${BASE}/authorize?${q}`, { headers: { Cookie: cookie } }));
  const html = await page.text();
  expect(page.status, html).toBe(200);
  expect(html).toContain('Test AI');
  expect(html).toContain('can never publish');
  const handle = /name="handle" value="([^"]+)"/.exec(html)![1];
  const setCookies = page.headers.getSetCookie().map((c) => c.split(';')[0]);
  const uid = /name="uid" value="([^"]+)"/.exec(html)![1];
  const form = new URLSearchParams({ handle, uid, decision: 'approve' });
  for (const s of scope.split(' ')) form.append('scope', s);
  if (review && html.includes('name="review"')) form.set('review', 'on');
  const approved = await fetchApp(new Request(`${BASE}/authorize`, {
    method: 'POST', redirect: 'manual',
    headers: { Cookie: [cookie, ...setCookies].join('; '), 'Content-Type': 'application/x-www-form-urlencoded', Origin: BASE },
    body: form,
  }));
  expect(approved.status).toBe(302);
  const code = new URL(approved.headers.get('location')!).searchParams.get('code')!;
  const tok = await fetchApp(new Request(`${BASE}/oauth/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: reg.client_id, code_verifier: verifier, resource: `${BASE}/mcp` }),
  }));
  const j = await tok.json<any>();
  expect(tok.status, JSON.stringify(j)).toBe(200);
  return j.access_token as string;
}

let rpcId = 1;
async function rpc(token: string | null, method: string, params: unknown = {}) {
  const res = await fetchApp(new Request(`${BASE}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: rpcId++, method, params }),
  }));
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* sse or empty */ }
  return { status: res.status, json, text, headers: res.headers };
}
const call = async (t: string | null, name: string, args: unknown = {}) => {
  const r = await rpc(t, 'tools/call', { name, arguments: args });
  expect(r.status, r.text).toBe(200);
  const res = r.json.result;
  const text = res.content[0].text;
  // invalid arguments are rejected by the SDK itself with a plain-text error
  try { return { error: !!res.isError, data: JSON.parse(text) }; } catch { return { error: !!res.isError, data: text }; }
};

describe('MCP server', () => {
  it('advertises OAuth discovery', async () => {
    // Claude requests the scopes named here, so both must be named or it never gets the editing tools.
    const challenge = await fetchApp(new Request(`${BASE}/mcp`, { method: 'POST' }));
    expect(challenge.headers.get('WWW-Authenticate')).toContain('scope="mcp:read mcp:write"');
    const meta = await fetchApp(new Request(`${BASE}/.well-known/oauth-protected-resource/mcp`));
    expect(meta.status).toBe(200);
    expect((await meta.json<any>()).resource).toBe(`${BASE}/mcp`);
  });

  it('read-only token sees only read tools', async () => {
    const f = await user('friend@example.com');
    const t = await mcpToken(f.cookie, 'mcp:read');
    const names = (await rpc(t, 'tools/list')).json.result.tools.map((x: any) => x.name);
    expect(names).toContain('search_homes');
    expect(names).not.toContain('create_home');
    expect(names).not.toContain('waiting'); // admin only
    // Asking for a change with it is refused in the way that lets the AI app ask the person for more.
    const more = await rpc(t, 'tools/call', { name: 'create_home', arguments: { title: 'Not allowed yet' } });
    expect(more.status).toBe(403);
    expect(more.headers.get('WWW-Authenticate')).toMatch(/insufficient_scope.*scope="mcp:read mcp:write"/);
  });

  it('an assistant can draft, add a photo and submit, but no tool can publish', async () => {
    const f = await user('friend@example.com');
    const t = await mcpToken(f.cookie, 'mcp:read mcp:write');
    const names = (await rpc(t, 'tools/list')).json.result.tools.map((x: any) => x.name);
    for (const banned of ['approve_listing', 'publish_listing', 'reject_listing', 'send_message', 'post_to_portal']) expect(names).not.toContain(banned);
    expect(names).toEqual(expect.arrayContaining(['create_home', 'update_home', 'add_photo', 'send_for_review']));

    const created = await call(t, 'create_home', { title: FULL.title, summary: FULL.summary });
    expect(created.data.status).toBe('draft');
    const id = created.data.id;
    const early = await call(t, 'send_for_review', { home_id: id });
    expect(early.error).toBe(true);
    expect(early.data.detail.missing).toContain('description');
    expect((await call(t, 'update_home', { home_id: id, changes: { description: FULL.description, location: FULL.location, unit: FULL.unit, rental: FULL.rental, contact: FULL.contact, portalLinks: FULL.portalLinks } })).error).toBe(false);
    for (let i = 0; i < 3; i++) {
      const p = await call(t, 'add_photo', { home_id: id, image_base64: btoa(String.fromCharCode(...JPEG)), room: 'living' });
      expect(p.error, JSON.stringify(p.data)).toBe(false);
    }
    // A real photo is far longer than what is read to see which tool is called, and has to arrive whole.
    const large = new Uint8Array(1_500_000);
    large.set(JPEG);
    expect((await call(t, 'add_photo', { home_id: id, image_base64: btoa(Array.from(large, (b) => String.fromCharCode(b)).join('')) })).error).toBe(false);
    expect((await call(t, 'my_homes')).data).toMatchObject([{ id, status: 'draft', missing: [], photos: 4 }]);
    const sub = await call(t, 'send_for_review', { home_id: id });
    expect(sub.data.status).toBe('submitted');
    // still not public: only a human admin on the web can approve
    expect((await api(null, 'GET', `/api/public/listings/${sub.data.slug}`)).status).toBe(404);
    const typo = await call(t, 'update_home', { home_id: id, changes: { rentt: 1 } });
    expect(typo.error).toBe(true);
  });

  it('an admin\'s MCP token still cannot approve; the web can', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const ft = await mcpToken(f.cookie, 'mcp:read mcp:write');
    const created = await call(ft, 'create_home', { title: 'Admin cannot approve via AI' });
    const at = await mcpToken(admin.cookie, 'mcp:read mcp:write');
    const names = (await rpc(at, 'tools/list')).json.result.tools.map((x: any) => x.name);
    expect(names).toContain('waiting');
    expect(names.some((n: string) => /approve|publish/.test(n))).toBe(false);
    // the service layer refuses an mcp-via admin even if some future tool called it
    await expect(approveListing(E, { ...admin.actor, via: 'mcp' }, created.data.id, 'x')).rejects.toMatchObject({ code: 'web_only' });
  });

  it('owners are isolated through MCP too', async () => {
    const a = await user('friend@example.com');
    const b = await user('other@example.com');
    const ta = await mcpToken(a.cookie, 'mcp:read mcp:write');
    const tb = await mcpToken(b.cookie, 'mcp:read mcp:write');
    const mine = await call(ta, 'create_home', { title: 'Private draft of A' });
    expect((await call(tb, 'get_home', { home: mine.data.id })).error).toBe(true);
    expect((await call(tb, 'update_home', { home_id: mine.data.id, changes: { title: 'Hijacked by B!' } })).error).toBe(true);
    expect((await call(tb, 'my_homes')).data).toEqual([]);
    expect((await call(ta, 'my_homes')).data).toHaveLength(1);
  });

  it('an admin connected over MCP only reaches their own listings; on the web they reach all', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const mine = await api(f.cookie, 'POST', '/api/listings', { title: 'Friend flat for rent' });
    const t = await mcpToken(admin.cookie, 'mcp:read mcp:write');
    expect((await call(t, 'get_home', { home: mine.json.id })).error).toBe(true); // not an owner view, and it is a draft
    expect((await call(t, 'update_home', { home_id: mine.json.id, changes: { title: 'Changed by admin AI' } })).error).toBe(true);
    expect((await call(t, 'remove_home', { home_id: mine.json.id })).error).toBe(true);
    expect((await api(admin.cookie, 'GET', `/api/listings/${mine.json.id}`)).status).toBe(200); // web admin still sees it
    expect((await api(f.cookie, 'GET', `/api/listings/${mine.json.id}`)).json.title).toBe('Friend flat for rent');
  });

  it('gives an admin none of the admin powers, only the list of what waits, and every other service refuses', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const t = await mcpToken(admin.cookie, 'mcp:read mcp:write');
    expect((await rpc(t, 'tools/list')).json.result.tools.map((x: any) => x.name).sort()).toEqual([
      'add_photo', 'create_home', 'fair_rent', 'get_home', 'my_homes', 'remove_home', 'remove_photo', 'search_homes', 'send_for_review', 'set_move_in_steps', 'set_status', 'update_home', 'waiting',
    ]);
    const ai = { ...admin.actor, via: 'mcp' as const };
    for (const [name, act] of Object.entries({
      reviewQueue: () => reviewQueue(E, ai), approve: () => approveListing(E, ai, 'x', 'x'), reject: () => rejectListing(E, ai, 'x', 'no'), takeDown: () => takeDown(E, ai, 'x', 'no'),
      allHomes: () => allHomes(E, ai, {}), dailyCheck: () => dailyCheck(E, ai), history: () => history(E, ai), listUsers: () => listUsers(E, ai, {}),
      setBlocked: () => setBlocked(E, ai, f.actor.id, true), setRole: () => setRole(E, ai, f.actor.id, 'admin'),
    })) await expect(act(), name).rejects.toMatchObject({ code: 'web_only' });
  });

  it('writes the move-in steps of the person\'s own home, and only over a version it has read', async () => {
    const f = await user('friend@example.com');
    const id = await completeListing(f.cookie);
    const t = await mcpToken(f.cookie, 'mcp:read mcp:write');
    const steps = [{ title: 'Register in the society app', by: 'each', due: 3 }, { title: 'Email the society', by: 'owner', mail: { to: 'office@example.com', subject: 'Tenants of {flat}', body: 'They are:\n{tenants}' } }];
    expect((await call(t, 'get_home', { home: id })).data.move_in).toEqual({ steps: [], revision: null });
    const saved = await call(t, 'set_move_in_steps', { home_id: id, steps });
    expect(saved.data).toMatchObject({ steps, see_at: `${BASE}/app/#/move-in/${id}` });
    expect(await call(t, 'set_move_in_steps', { home_id: id, steps: [] })).toMatchObject({ error: true, data: { error: 'conflict', detail: { steps, revision: saved.data.revision } } });
    expect((await call(t, 'set_move_in_steps', { home_id: id, steps: steps.slice(1), revision: saved.data.revision })).data.steps).toHaveLength(1);
    // A made-up word in braces is refused with the list of the real ones.
    const wrong = await call(t, 'set_move_in_steps', { home_id: id, steps: [{ ...steps[1], mail: { to: 'office@example.com', subject: 'Hello', body: 'PAN of all: {pan}' } }] });
    expect([wrong.error, String(wrong.data)]).toEqual([true, expect.stringContaining('{registration number}')]);
    const other = await mcpToken((await user('other@example.com')).cookie, 'mcp:read mcp:write');
    expect((await call(other, 'set_move_in_steps', { home_id: id, steps: [] })).error).toBe(true);
  });

  it('stops at once when the person is blocked', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const t = await mcpToken(f.cookie, 'mcp:read mcp:write');
    expect((await call(t, 'my_homes')).error).toBe(false);
    expect((await api(admin.cookie, 'POST', `/api/admin/users/${f.actor.id}/blocked`, { value: true })).status).toBe(200);
    expect((await rpc(t, 'tools/call', { name: 'my_homes', arguments: {} })).status).toBe(403);
  });

  it('an edit made by an assistant waits beside the live version, and others keep seeing the approved one', async () => {
    const f = await user('friend@example.com');
    const other = await user('other@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    await approveHome(admin.cookie, id);
    const mine = await mcpToken(f.cookie, 'mcp:read mcp:write');
    const theirs = await mcpToken(other.cookie, 'mcp:read');
    const saved = await call(mine, 'update_home', { home_id: id, changes: { title: 'Changed by my own AI' } });
    expect(saved.data).toMatchObject({ status: 'published', edit: 'waiting', title: 'Changed by my own AI' });
    expect((await call(theirs, 'get_home', { home: id })).data.listing.title).toBe(FULL.title);
    expect((await call(theirs, 'search_homes', {})).data.results.map((r: any) => r.title)).toEqual([FULL.title]);
    // The owner's link goes to the version the answer describes; everybody else's to the page that is live.
    expect((await call(mine, 'get_home', { home: id })).data.listing.url).toMatch(/\/preview$/);
    expect((await call(theirs, 'get_home', { home: id })).data.listing.url).not.toContain('preview');
    await E.DB.prepare("UPDATE listings SET last_confirmed_at = '2026-01-01T00:00:00.000Z' WHERE id = ?").bind(id).run();
    expect((await call(mine, 'my_homes')).data[0]).toMatchObject({ confirmDue: true, edit: 'waiting' });
    expect((await call(mine, 'set_status', { home_id: id, to: 'still_free' })).data).toMatchObject({ status: 'published', confirmDue: false });
    // Confirming never opens a home that its owner closed in the meantime. Opening it again has to be asked for.
    await api(f.cookie, 'POST', `/api/listings/${id}/availability`, { to: 'rented' });
    expect(await call(mine, 'set_status', { home_id: id, to: 'still_free' })).toMatchObject({ error: true, data: { error: 'bad_state' } });
    expect((await call(mine, 'my_homes')).data[0].status).toBe('rented');
    expect((await call(mine, 'set_status', { home_id: id, to: 'available' })).data.status).toBe('published');
  });
});

describe('without an account', () => {
  const open = async (f: { cookie: string }, admin: { cookie: string }, overrides = {}) => {
    const id = await completeListing(f.cookie, overrides);
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    await approveHome(admin.cookie, id);
    return id;
  };

  it('connects, lists the tools and says which ones need no sign-in', async () => {
    const hello = await rpc(null, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'Any AI', version: '1' } });
    expect(hello.status).toBe(200);
    expect(hello.json.result.serverInfo.name).toBe('easymylease');
    const tools = (await rpc(null, 'tools/list')).json.result.tools as any[];
    const free = tools.filter((t) => t._meta.securitySchemes.some((x: any) => x.type === 'noauth')).map((t) => t.name);
    expect(free).toEqual(['search_homes', 'get_home', 'fair_rent']);
    expect(tools.map((t) => t.name)).toContain('create_home'); // listed, so an assistant can offer it
    expect(tools.map((t) => t.name)).not.toContain('waiting');
    for (const t of tools) expect(t.title && (t.annotations.readOnlyHint || t.annotations.destructiveHint !== undefined), t.name).toBeTruthy();
    // No stream to listen on. A 401 here would make clients ask for a sign-in at once.
    expect((await fetchApp(new Request(`${BASE}/mcp`, { headers: { Accept: 'text/event-stream' } }))).status).toBe(405);
  });

  it('finds and opens a live home with nothing private in it, and never one that is not live', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await open(f, admin);
    const draft = await completeListing(f.cookie, { title: 'A draft nobody may see' });
    const found = await call(null, 'search_homes', { city: 'pune', max_rent: 30000 });
    expect(found.data.results).toHaveLength(1);
    const { url, slug } = found.data.results[0];
    expect(url).toBe(`${BASE}/l/${slug}`);
    for (const home of [slug, id, url, `${url}.md?x=1`]) {
      const h = await call(null, 'get_home', { home });
      expect(h.data).toMatchObject({ scope: 'public', listing: { title: FULL.title, contact: { name: 'Asha', phone: null } } });
      expect(h.data.listing.photos[0].url).toMatch(/^https:\/\/eml\.test\/media\//);
      expect(JSON.stringify(h.data)).not.toMatch(/B-502|9800000001|Key with security|friend@example/);
    }
    expect((await call(null, 'get_home', { home: draft })).error).toBe(true);
  });

  it('checks a rent from homes that were public, and from no others', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const let_ = await open(f, admin, { title: 'Let after it was approved' });
    await api(f.cookie, 'POST', `/api/listings/${let_}/availability`, { to: 'rented' });
    const never = await completeListing(f.cookie, { title: 'Rented, never approved', rental: { ...FULL.rental, expectedRent: 99000 } });
    await E.DB.prepare("UPDATE listings SET status = 'rented' WHERE id = ?").bind(never).run();
    const r = (await call(null, 'fair_rent', { city: 'Pune', bedrooms: 2 })).data;
    expect(r).toMatchObject({ count: 1, median: 30000, comparables: [{ title: 'Let after it was approved', status: 'rented' }] });
    expect(r.comparables[0]).not.toHaveProperty('slug'); // its page is gone
  });

  it('asks for a sign-in at the first call that needs one, in the ways Claude and ChatGPT read', async () => {
    for (const name of ['my_homes', 'create_home', 'add_photo', 'send_for_review', 'waiting']) {
      const r = await rpc(null, 'tools/call', { name, arguments: { title: 'My flat in Baner' } });
      expect(r.status, name).toBe(401);
      const challenge = r.headers.get('WWW-Authenticate')!;
      expect(challenge).toContain(`resource_metadata="${BASE}/.well-known/oauth-protected-resource/mcp"`);
      expect(challenge).toContain('scope="mcp:read mcp:write"');
      expect(r.json.result.isError).toBe(true);
      expect(r.json.result._meta['mcp/www_authenticate'][0]).toMatch(/error="[^"]+".*error_description="/);
    }
    // One closed call in a batch closes the batch.
    const batch = await fetchApp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify([{ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'search_homes', arguments: {} } }, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'my_homes', arguments: {} } }]) }));
    expect(batch.status).toBe(401);
    // A body that does not say how long it is gets read only as far as a search could need.
    let sent = 0;
    const body = new ReadableStream({ pull(c) { sent += 1; if (sent > 200) c.close(); else c.enqueue(new Uint8Array(32 * 1024).fill(32)); } });
    expect((await fetchApp(new Request(`${BASE}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }))).status).toBe(401);
    expect(sent).toBeLessThan(20);
    // A token that is not ours is an error, not a visitor.
    expect((await rpc('nonsense', 'tools/call', { name: 'search_homes', arguments: {} })).status).toBe(401);
    expect((await E.DB.prepare('SELECT COUNT(*) AS n FROM listings').first<{ n: number }>())!.n).toBe(0);
  });
});

describe('homes that wait, for an admin\'s own AI', () => {
  it('shows what would be public, with the checks, and nothing about the owner', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const id = await completeListing(f.cookie, { description: 'Call 98000 00001 to see it.', contact: { ...FULL.contact, publishPhone: false } });
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    const t = await mcpToken(admin.cookie, 'mcp:read');
    const { homes, review_at } = (await call(t, 'waiting')).data;
    expect(review_at).toBe(`${BASE}/app/#/admin`);
    expect(homes).toMatchObject([{ id, what: 'a new home', photos: 3, checks: [{ ok: false, text: 'A phone number is in the text' }, { ok: true }] }]);
    expect(JSON.stringify({ ...homes[0], description: '' })).not.toMatch(/B-502|Asha|\+91|Key with security|friend@example/);
    const member = await mcpToken(f.cookie, 'mcp:read');
    expect((await call(member, 'waiting')).error).toBe(true);
    await expect(waitingHomes(E, { ...f.actor, via: 'mcp' })).rejects.toMatchObject({ code: 'admin_only' });
  });

  it('opens only to an app that was allowed to read them, not to one connected before or without it', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const names = async (t: string) => (await rpc(t, 'tools/list')).json.result.tools.map((x: any) => x.name);
    const before = await mcpToken(f.cookie, 'mcp:read'); // connected as a member, and an admin since
    await setRole(E, admin.actor, f.actor.id, 'admin');
    expect(await names(before)).not.toContain('waiting');
    expect((await call(before, 'waiting')).error).toBe(true);
    expect(await names(await mcpToken(f.cookie, 'mcp:read', false))).not.toContain('waiting');
    const allowed = await mcpToken(f.cookie, 'mcp:read');
    expect((await call(allowed, 'waiting')).data.homes).toEqual([]);
    await setRole(E, admin.actor, f.actor.id, 'member');
    expect(await names(allowed)).not.toContain('waiting');
  });
});

describe('consent page', () => {
  async function openConsent(cookie: string) {
    const reg = await (await fetchApp(new Request(`${BASE}/oauth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_name: 'X', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none', grant_types: ['authorization_code'], response_types: ['code'] }) }))).json<any>();
    const q = new URLSearchParams({ response_type: 'code', client_id: reg.client_id, redirect_uri: REDIRECT, scope: 'mcp:read', state: 's', code_challenge: 'x'.repeat(43), code_challenge_method: 'S256', resource: `${BASE}/mcp` });
    const page = await fetchApp(new Request(`${BASE}/authorize?${q}`, { headers: { Cookie: cookie } }));
    const html = await page.text();
    return { handle: /name="handle" value="([^"]+)"/.exec(html)![1], uid: /name="uid" value="([^"]+)"/.exec(html)![1], bindingCookies: page.headers.getSetCookie().map((c) => c.split(';')[0]) };
  }
  const approve = (cookie: string, c: Awaited<ReturnType<typeof openConsent>>) =>
    fetchApp(new Request(`${BASE}/authorize`, {
      method: 'POST', redirect: 'manual',
      headers: { Cookie: [cookie, ...c.bindingCookies].join('; '), 'Content-Type': 'application/x-www-form-urlencoded', Origin: BASE },
      body: new URLSearchParams({ handle: c.handle, uid: c.uid, decision: 'approve', scope: 'mcp:read' }),
    }));

  it('refuses to authorize as a different account than the page showed, and accepts the same account', async () => {
    const a = await user('friend@example.com');
    const b = await user('other@example.com');
    const consent = await openConsent(a.cookie); // page shown to A
    const switched = await approve(b.cookie, consent); // B's session submits it
    expect(switched.status).toBe(400);
    expect(await switched.text()).toContain('different account');
    expect(switched.headers.get('location')).toBeNull();
    expect((await approve(a.cookie, consent)).status).toBe(302); // control: the same account goes through
  });
});

describe('safety details', () => {
  it('consent with no permission ticked is refused, not turned into read access', async () => {
    const f = await user('friend@example.com');
    const reg = await (await fetchApp(new Request(`${BASE}/oauth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_name: 'X', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none', grant_types: ['authorization_code'], response_types: ['code'] }) }))).json<any>();
    const q = new URLSearchParams({ response_type: 'code', client_id: reg.client_id, redirect_uri: REDIRECT, scope: 'mcp:read', state: 's', code_challenge: 'x'.repeat(43), code_challenge_method: 'S256', resource: `${BASE}/mcp` });
    const page = await fetchApp(new Request(`${BASE}/authorize?${q}`, { headers: { Cookie: f.cookie } }));
    const html = await page.text();
    const handle = /name="handle" value="([^"]+)"/.exec(html)![1];
    const res = await fetchApp(new Request(`${BASE}/authorize`, {
      method: 'POST', redirect: 'manual',
      headers: { Cookie: [f.cookie, ...page.headers.getSetCookie().map((c) => c.split(';')[0])].join('; '), 'Content-Type': 'application/x-www-form-urlencoded', Origin: BASE },
      body: new URLSearchParams({ handle, uid: f.actor.id, decision: 'approve' }),
    }));
    expect(res.status).toBe(400);
    expect(res.headers.get('location')).toBeNull();
  });

  it('image_url: refuses a redirect to http and cuts off an oversized body without Content-Length', async () => {
    const f = await user('friend@example.com');
    const t = await mcpToken(f.cookie, 'mcp:read mcp:write');
    const id = (await call(t, 'create_home', { title: 'Image fetch test flat' })).data.id;
    const real = globalThis.fetch;
    let pulled = 0;
    globalThis.fetch = (async (u: any) => {
      const url = String(u);
      if (url.includes('redirects')) return new Response(null, { status: 302, headers: { location: 'http://plain.example/x.jpg' } });
      const body = new ReadableStream({ pull(c) { pulled += 1; c.enqueue(new Uint8Array(512 * 1024).fill(1)); }, });
      return new Response(body, { status: 200 }); // no Content-Length, never ends
    }) as any;
    try {
      const a = await call(t, 'add_photo', { home_id: id, image_url: 'https://img.example/redirects.jpg' });
      expect(a.error).toBe(true);
      expect(JSON.stringify(a.data)).toContain('https');
      const b = await call(t, 'add_photo', { home_id: id, image_url: 'https://img.example/endless.jpg' });
      expect(b.error).toBe(true);
      expect(b.data.error).toBe('too_large');
      expect(pulled).toBeLessThan(10); // stopped early instead of buffering everything
    } finally {
      globalThis.fetch = real;
    }
  });
});
