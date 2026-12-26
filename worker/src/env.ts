import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider';

export interface Env {
  DB: D1Database;
  OAUTH_KV: KVNamespace;
  MEDIA: KVNamespace;
  ASSETS?: Fetcher; // injected by Cloudflare Pages in advanced mode
  OAUTH_PROVIDER: OAuthHelpers;
  BASE_URL: string;
  ADMIN_EMAILS: string;
  ENVIRONMENT: string; // production | development | test
  SESSION_SECRET: string;
  TICK_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  CF_API_TOKEN?: string; // read-only Account Analytics, for the usage check
  CF_ACCOUNT_ID?: string;
}

export type Via = 'web' | 'mcp';
/** Everyone with an account is a member. `broker` is only a value until brokers are built (docs/ai-native-plan.md, step 5). */
export type Role = 'member' | 'broker' | 'admin';

/** Who is acting, and through which door. Every permission check takes one of these. */
export interface Actor {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  via: Via;
}

export class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500,
    public code: string,
    message: string,
    public detail?: unknown,
  ) {
    super(message);
  }
}
