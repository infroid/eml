import { OAuthProvider } from '@cloudflare/workers-oauth-provider';
import { app } from './app';
import type { Env } from './env';
import { loadActor } from './services/users';
import { handleMcp } from './mcp';
import { ensureSchema } from './services/migrate';
import { insufficientScope } from '@cloudflare/workers-oauth-provider';

const SCOPES = ['mcp:read', 'mcp:write'];

const mcpHandler = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext & { props?: { userId: string }; auth?: { scope: string[] } }) {
    const userId = ctx.props?.userId;
    const actor = userId ? await loadActor(env, userId, 'mcp') : null;
    if (!actor) return new Response('Account not available', { status: 403 });
    const scopes = ctx.auth?.scope ?? [];
    if (!scopes.includes('mcp:read')) return insufficientScope(ctx.auth as any, ['mcp:read']);
    return handleMcp(request, env, actor, scopes);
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
    return provider(env).fetch(request, env, ctx);
  },
};
