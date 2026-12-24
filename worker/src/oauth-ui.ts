// /authorize for MCP clients (Claude, ChatGPT, Cursor...). The person signs in with Google first
// (same session as the web app), then sees a consent page naming the client and the access it asks for.
import { AuthorizationError, CimdFetchError, type ConsentDescription } from '@cloudflare/workers-oauth-provider';
import type { Hono } from 'hono';
import { sessionActor } from './auth';
import { ICON_LINKS, LOGO } from './brand';
import type { Env } from './env';
import { esc } from './util';

export const SCOPE_TEXT: Record<string, string> = {
  'mcp:read': 'Read your listings and search live listings',
  'mcp:write': 'Draft and edit your listings, add photos, submit them for review',
};

function page(d: ConsentDescription, handle: string, userEmail: string, userId: string) {
  const origin = d.clientDomain ? `Published by <strong>${esc(d.clientDomain)}</strong>.` : 'This app registered itself; its name is not verified.';
  const scopes = d.scope
    .map((s) => `<label class="scope"><input type="checkbox" name="scope" value="${esc(s)}" checked> <span><b>${esc(s)}</b><small>${esc(SCOPE_TEXT[s] ?? '')}</small></span></label>`)
    .join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Allow ${esc(d.clientName)} · EaseMyLease</title><link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&family=Instrument+Sans:wght@400;500;600&display=swap" rel="stylesheet"><link rel="stylesheet" href="/app/eml.css">${ICON_LINKS}
<main class="narrow"><div class="card">
<div class="brand" role="img" aria-label="EaseMyLease">${LOGO}</div>
<h1>Allow ${esc(d.clientName)}?</h1>
<p>${origin} It will act as <strong>${esc(userEmail)}</strong>, with your permissions only. It can never publish a listing or contact anyone: you and an admin approve every listing in the web app.</p>
<p class="muted">Access is sent to <strong>${esc(d.redirectHost)}</strong>.</p>
${d.redirectIsLoopback ? '<p class="warn"><strong>This sends access to an app on your computer.</strong> Continue only if you just started signing in from it.</p>' : ''}
<form method="post"><input type="hidden" name="handle" value="${esc(handle)}"><input type="hidden" name="uid" value="${esc(userId)}">${scopes}
<div class="row"><button class="btn primary" name="decision" value="approve">Allow</button><button class="btn" name="decision" value="deny">Deny</button></div></form>
</div></main></html>`;
}

const html = (body: string, headers: Headers, status = 200) => {
  headers.set('Content-Type', 'text/html; charset=utf-8');
  return new Response(body, { status, headers });
};

export function mountOAuthUi(app: Hono<{ Bindings: Env }>) {
  app.get('/authorize', async (c) => {
    const env = c.env;
    const actor = await sessionActor(c, env);
    if (!actor) {
      const u = new URL(c.req.url);
      return c.redirect(`/auth/google?next=${encodeURIComponent(u.pathname + u.search)}`);
    }
    try {
      const oauth = env.OAUTH_PROVIDER;
      const req = await oauth.parseAuthRequest(c.req.raw);
      const details = await oauth.describeConsent(req);
      const consent = await oauth.beginConsent(req);
      return html(page(details, consent.handle, actor.email, actor.id), consent.headers);
    } catch (e) {
      if (e instanceof AuthorizationError && e.redirectTo) return Response.redirect(e.redirectTo, 302);
      if (e instanceof AuthorizationError || e instanceof CimdFetchError) {
        return c.text(e instanceof AuthorizationError ? e.description : 'This app could not be verified.', 400);
      }
      throw e;
    }
  });

  app.post('/authorize', async (c) => {
    const env = c.env;
    const actor = await sessionActor(c, env);
    if (!actor) return c.text('Sign in first', 401);
    try {
      const oauth = env.OAUTH_PROVIDER;
      const form = await c.req.raw.formData();
      const handle = String(form.get('handle'));
      // The page named one account. If the browser switched accounts since, do not authorize the client as the new one.
      if (form.get('uid') !== actor.id) return c.text('You signed in as a different account after this page opened. Start again from your AI app.', 400);
      if (form.get('decision') !== 'approve') {
        const denied = await oauth.denyConsent(c.req.raw, handle);
        return new Response(null, { status: 302, headers: denied.headers });
      }
      const picked = form.getAll('scope').map(String);
      // Ticking nothing must not quietly grant read access. The page stays valid, so the person can go back and choose.
      if (!picked.length) return c.text('Select at least one permission, or press Deny. Go back to choose.', 400);
      const approved = await oauth.approveConsent(c.req.raw, handle, { scope: picked });
      const scope = approved.request.scope;
      const { redirectTo } = await oauth.completeAuthorization({
        request: approved.request, // from storage, never from the form
        userId: actor.id,
        metadata: { email: actor.email },
        scope,
        props: { userId: actor.id },
      });
      approved.headers.set('Location', redirectTo);
      return new Response(null, { status: 302, headers: approved.headers });
    } catch (e) {
      if (e instanceof AuthorizationError || e instanceof CimdFetchError) return c.text('This approval page expired or was already used. Start again from your AI app.', 400);
      throw e;
    }
  });
}
