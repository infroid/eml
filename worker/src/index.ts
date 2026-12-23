import { OAuthProvider } from '@cloudflare/workers-oauth-provider';
import { app } from './app';
import type { Env } from './env';
import { loadActor } from './services/users';
import { handleMcp } from './mcp';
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
      requiredScopes: ['mcp:read'],
      resourceMetadata: { resource: `${env.BASE_URL}/mcp`, authorization_servers: [env.BASE_URL], resource_name: 'EaseMyLease' },
      clientIdMetadataDocumentEnabled: true,
    });
    providers.set(env.BASE_URL, p);
  }
  return p;
}

export default {
  fetch: (request: Request, env: Env, ctx: ExecutionContext) => provider(env).fetch(request, env, ctx),
};
