import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { b64url } from '../src/util';
import { FULL, JPEG, api, user } from './helpers';

const BASE = 'https://eml.test';
const fetchApp = (req: Request) => (exports as any).default.fetch(req) as Promise<Response>;
const REDIRECT = 'https://client.example/callback';

/** Full OAuth 2.1 + PKCE dance, as an MCP client would do it, signed in via the web session cookie. */
async function mcpToken(cookie: string, scope: string) {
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
  return { status: res.status, json, text };
}
const call = async (t: string, name: string, args: unknown = {}) => {
  const r = await rpc(t, 'tools/call', { name, arguments: args });
  expect(r.status, r.text).toBe(200);
  const res = r.json.result;
  const text = res.content[0].text;
  // invalid arguments are rejected by the SDK itself with a plain-text error
  try { return { error: !!res.isError, data: JSON.parse(text) }; } catch { return { error: !!res.isError, data: text }; }
};

describe('MCP server', () => {
  it('requires a token and advertises OAuth discovery', async () => {
    const r = await rpc(null, 'tools/list');
    expect(r.status).toBe(401);
    const meta = await fetchApp(new Request(`${BASE}/.well-known/oauth-protected-resource/mcp`));
    expect(meta.status).toBe(200);
    expect((await meta.json<any>()).resource).toBe(`${BASE}/mcp`);
  });

  it('read-only token sees only read tools', async () => {
    const f = await user('friend@example.com');
    const t = await mcpToken(f.cookie, 'mcp:read');
    const names = (await rpc(t, 'tools/list')).json.result.tools.map((x: any) => x.name);
    expect(names).toContain('search_listings');
    expect(names).not.toContain('create_listing_draft');
    expect(names).not.toContain('usage_report'); // admin only
  });

  it('an assistant can draft, add a photo and submit, but no tool can publish', async () => {
    const f = await user('friend@example.com');
    const t = await mcpToken(f.cookie, 'mcp:read mcp:write');
    const names = (await rpc(t, 'tools/list')).json.result.tools.map((x: any) => x.name);
    for (const banned of ['approve_listing', 'publish_listing', 'reject_listing', 'send_message', 'post_to_portal']) expect(names).not.toContain(banned);
    expect(names).toEqual(expect.arrayContaining(['create_listing_draft', 'update_listing', 'add_photo', 'submit_listing_for_review']));

    const created = await call(t, 'create_listing_draft', { title: FULL.title, summary: FULL.summary });
    expect(created.data.status).toBe('draft');
    const id = created.data.id;
    const early = await call(t, 'submit_listing_for_review', { listing_id: id });
    expect(early.error).toBe(true);
    expect(early.data.detail.missing).toContain('description');
    expect((await call(t, 'update_listing', { listing_id: id, changes: { description: FULL.description, location: FULL.location, unit: FULL.unit, rental: FULL.rental, contact: FULL.contact } })).error).toBe(false);
    for (let i = 0; i < 3; i++) {
      const p = await call(t, 'add_photo', { listing_id: id, image_base64: btoa(String.fromCharCode(...JPEG)), room: 'living' });
      expect(p.error, JSON.stringify(p.data)).toBe(false);
    }
    expect((await call(t, 'check_listing', { listing_id: id })).data.readyToSubmit).toBe(true);
    const sub = await call(t, 'submit_listing_for_review', { listing_id: id });
    expect(sub.data.status).toBe('submitted');
    // still not public: only a human admin on the web can approve
    expect((await api(null, 'GET', `/api/public/listings/${sub.data.slug}`)).status).toBe(404);
    const typo = await call(t, 'update_listing', { listing_id: id, changes: { rentt: 1 } });
    expect(typo.error).toBe(true);
  });

  it('an admin\'s MCP token still cannot approve; the web can', async () => {
    const f = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const ft = await mcpToken(f.cookie, 'mcp:read mcp:write');
    const created = await call(ft, 'create_listing_draft', { title: 'Admin cannot approve via AI' });
    const at = await mcpToken(admin.cookie, 'mcp:read mcp:write');
    const names = (await rpc(at, 'tools/list')).json.result.tools.map((x: any) => x.name);
    expect(names).toContain('usage_report');
    expect(names.some((n: string) => /approve|publish/.test(n))).toBe(false);
    // the service layer refuses an mcp-via admin even if some future tool called it
    const { approveListing } = await import('../src/services/listings');
    const { E } = await import('./helpers');
    await expect(approveListing(E, { ...admin.actor, via: 'mcp' }, created.data.id, 'x')).rejects.toMatchObject({ code: 'web_only' });
  });

  it('owners are isolated through MCP too', async () => {
    const a = await user('friend@example.com');
    const admin = await user('admin@example.com');
    const b = await user('other@example.com');
    await api(admin.cookie, 'POST', `/api/admin/users/${b.actor.id}/can-list`, { value: true });
    const ta = await mcpToken(a.cookie, 'mcp:read mcp:write');
    const tb = await mcpToken(b.cookie, 'mcp:read mcp:write');
    const mine = await call(ta, 'create_listing_draft', { title: 'Private draft of A' });
    expect((await call(tb, 'get_listing', { listing: mine.data.id })).error).toBe(true);
    expect((await call(tb, 'update_listing', { listing_id: mine.data.id, changes: { title: 'Hijacked by B!' } })).error).toBe(true);
    expect((await call(tb, 'my_listings')).data).toEqual([]);
    expect((await call(ta, 'my_listings')).data).toHaveLength(1);
  });

  it('a user with no listing rights is refused by the draft tool', async () => {
    const s = await user('stranger@example.com');
    const t = await mcpToken(s.cookie, 'mcp:read mcp:write');
    const r = await call(t, 'create_listing_draft', { title: 'Stranger flat title' });
    expect(r.error).toBe(true);
    expect(r.data.error).toBe('invite_only');
  });
});

describe('consent page', () => {
  it('refuses to authorize as a different account than the page showed', async () => {
    const a = await user('friend@example.com');
    const res = await fetchApp(new Request(`${BASE}/authorize`, {
      method: 'POST', redirect: 'manual',
      headers: { Cookie: a.cookie, 'Content-Type': 'application/x-www-form-urlencoded', Origin: BASE },
      body: new URLSearchParams({ handle: 'h', decision: 'approve', uid: 'someone-else' }),
    }));
    expect(res.status).toBe(400);
  });
});
