import { OAuthProvider, insufficientScope } from '@cloudflare/workers-oauth-provider';
import { app } from './app';
import type { Env } from './env';
import { loadActor } from './services/users';
import { READ, WRITE, handleMcp, needs } from './mcp';
import { ensureSchema } from './services/migrate';
import { readUpTo } from './util';

const SCOPES = [READ, WRITE];

// ---- /mcp: one address, with and without an account ----
interface Call { id?: string | number; method?: string; params?: { name?: string } }
const MAX_OPEN_BODY = 64 * 1024; // a search is tiny; anything larger is a photo, and that needs an account

/** The JSON-RPC calls in a request, without using up its body; null when it cannot be read as such. */
async function callsIn(request: Request): Promise<Call[] | null> {
  if (request.method !== 'POST' || !request.body || Number(request.headers.get('content-length') ?? 0) > MAX_OPEN_BODY) return null;
  const bytes = await readUpTo(request.clone().body!, MAX_OPEN_BODY); // the header can be missing
  if (!bytes) return null;
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  const calls = (Array.isArray(body) ? body : [body]) as Call[];
  return calls.length && calls.every((c) => typeof c === 'object' && c !== null && typeof c.method === 'string') ? calls : null;
}
const permission = (c: Call) => (c.method === 'tools/call' ? needs(c.params?.name) : null);

/**
 * Nobody has to sign in to look around: connecting, listing the tools and the three open tools work without a token.
 * A call to any other tool gets the 401 that makes Claude show its Connect card and then try again
 * (claude.com/docs/connectors/building/lazy-authentication). ChatGPT looks for the same challenge inside the answer
 * (developers.openai.com/plugins/build/auth), so it is in both places.
 */
async function withoutAccount(request: Request, env: Env, signIn: () => Promise<Response>) {
  if (request.method === 'GET' || request.method === 'DELETE') return new Response(null, { status: 405, headers: { Allow: 'POST' } }); // we never start a message ourselves
  const calls = await callsIn(request);
  const closed = calls?.find(permission);
  if (calls && !closed) {
    const res = await handleMcp(request, env, null, []);
    const open = new Response(res.body, res);
    open.headers.set('Access-Control-Allow-Origin', '*');
    return open;
  }
  const res = await signIn();
  const challenge = res.headers.get('WWW-Authenticate');
  if (!closed || res.status !== 401 || !challenge) return res;
  const why = 'Sign in to EaseMyLease to do this. Searching for homes works without an account.';
  const headers = new Headers(res.headers);
  headers.delete('Content-Length');
  headers.set('Content-Type', 'application/json');
  return new Response(
    JSON.stringify({ jsonrpc: '2.0', id: closed.id ?? null, result: { isError: true, content: [{ type: 'text', text: why }], _meta: { 'mcp/www_authenticate': [`${challenge}, error="invalid_token", error_description="${why}"`] } } }),
    { status: 401, headers },
  );
}

const mcpHandler = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext & { props?: { userId: string; review?: boolean }; auth?: { scope: string[] } }) {
    const userId = ctx.props?.userId;
    const actor = userId ? await loadActor(env, userId, 'mcp') : null;
    if (!actor) return new Response('Account not available', { status: 403 });
    const scopes = ctx.auth?.scope ?? [];
    if (!scopes.includes(READ)) return insufficientScope(ctx.auth as any, [READ]);
    // The person allowed reading only, and now asks for a change: their AI app can ask them again.
    const calls = await callsIn(request);
    if (calls?.some((c) => permission(c) === WRITE) && !scopes.includes(WRITE)) return insufficientScope(ctx.auth as any, SCOPES);
    return handleMcp(request, env, actor, scopes, ctx.props?.review === true);
  },
};

const providers = new Map<string, OAuthProvider<Env>>();

/** Built once per base URL (the MCP resource URL comes from the environment). */
function provider(env: Env) {
  let p = providers.get(env.BASE_URL);
  if (!p) {
    p = new OAuthProvider<Env>({
      apiRoute: '/mcp',
      apiHandler: mcpHandler as any,
      defaultHandler: app as any,
      authorizeEndpoint: '/authorize',
      tokenEndpoint: '/oauth/token',
      clientRegistrationEndpoint: '/oauth/register',
      scopesSupported: SCOPES,
      // Claude asks for exactly what this names, so naming only read would hide every editing tool.
      // It is advertised, not enforced: the person can untick write on the approval page.
      requiredScopes: SCOPES,
      resourceMetadata: { resource: `${env.BASE_URL}/mcp`, authorization_servers: [env.BASE_URL], resource_name: 'EaseMyLease' },
      clientIdMetadataDocumentEnabled: true,
    });
    providers.set(env.BASE_URL, p);
  }
  return p;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    // PR previews live on a different address per branch: use the one the request came in on.
    if (env.ENVIRONMENT === 'preview') env = { ...env, BASE_URL: new URL(request.url).origin };
    try {
      await ensureSchema(env);
    } catch (e) {
      console.error('schema check failed', e);
      return Response.json({ error: 'database_unavailable', message: 'The database is not reachable right now. Try again shortly.' }, { status: 503 });
    }
    const signIn = () => provider(env).fetch(request, env, ctx);
    const door = new URL(request.url).pathname === '/mcp' && request.method !== 'OPTIONS' && !request.headers.has('Authorization');
    return door ? withoutAccount(request, env, signIn) : signIn();
  },
};
