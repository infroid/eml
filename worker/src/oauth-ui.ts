// /authorize for MCP clients (Claude, ChatGPT, Cursor...). The person signs in with Google first
// (same session as the web app), then sees a consent page naming the client and the access it asks for.
import { AuthorizationError, CimdFetchError, type ConsentDescription } from '@cloudflare/workers-oauth-provider';
import type { Hono } from 'hono';
import { sessionActor } from './auth';
import { keys } from '../../design/draw';
import { button, icon, page as shell } from '../../design/html';
import { DESIGN, LOGO } from './brand';
import type { Actor, Env } from './env';
import { esc } from './util';

export const SCOPE_TEXT: Record<string, string> = {
  'mcp:read': 'Read your homes and search the open ones',
  'mcp:write': 'Draft and change your homes and their move-in steps, add photos, send them for review, pause, reopen or remove them',
};

const tick = (name: string, value: string, text: string, hint: string) =>
  `<label class="eml-check"><input type="checkbox" name="${name}" value="${esc(value)}" checked><span>${esc(text)}<span class="eml-hint">${esc(hint)}</span></span></label>`;

function page(d: ConsentDescription, handle: string, actor: Actor) {
  const origin = d.clientDomain ? `Published by <b>${esc(d.clientDomain)}</b>.` : 'This app registered itself; its name is not verified.';
  const scopes = d.scope
    .map((s) => tick('scope', s, SCOPE_TEXT[s] ?? s, s))
    // Other people's homes, so an admin allows it by name, for each app.
    .concat(actor.role === 'admin' && d.scope.includes('mcp:read') ? tick('review', 'on', 'Read the homes that wait for review', 'Because you are an admin. Without the owner\'s name or phone, and without approving.') : [])
    .join('');
  return shell({
    title: `Allow ${d.clientName} · EaseMyLease`, logo: LOGO, version: DESIGN, noindex: true, bare: true,
    body: `<div class="eml-wrap"><div class="eml-consent">${keys()}
<h1 class="eml-title">Allow ${esc(d.clientName)}?</h1>
<p>${origin} It will act as <b>${esc(actor.email)}</b>, with your permissions only. It can never publish a listing or contact anyone: you and an admin approve every listing in the web app.</p>
${d.redirectIsLoopback ? `<div class="eml-notice">${icon('alert', 24)}<div><b>This sends access to an app on your computer.</b><p>Continue only if you just started signing in from it.</p></div></div>` : ''}
<form method="post" class="eml-stack"><input type="hidden" name="handle" value="${esc(handle)}"><input type="hidden" name="uid" value="${esc(actor.id)}"><fieldset><legend class="eml-sr">What it may do</legend>${scopes}</fieldset>
<p class="eml-hint">Access is sent to ${esc(d.redirectHost)}.</p>
<div class="eml-row">${button('Allow', { variant: 'primary', size: 'lg', attrs: 'name="decision" value="approve"' })}${button('Do not allow', { size: 'lg', attrs: 'name="decision" value="deny"' })}</div></form>
</div></div>`,
  });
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
      return html(page(details, consent.handle, actor), consent.headers);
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
        props: { userId: actor.id, review: actor.role === 'admin' && form.get('review') === 'on' },
      });
      approved.headers.set('Location', redirectTo);
      return new Response(null, { status: 302, headers: approved.headers });
    } catch (e) {
      if (e instanceof AuthorizationError || e instanceof CimdFetchError) return c.text('This approval page expired or was already used. Start again from your AI app.', 400);
      throw e;
    }
  });
}
