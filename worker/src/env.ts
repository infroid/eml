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
  DATA_KEY?: string; // locks ID details, agreement terms and papers (services/seal.ts)
  MAPS_KEY?: string; // Google Maps browser key; without it there is no map anywhere (services/map.ts)
  MAPS_DAILY_LIMIT?: string; // map loads a day, 320 when not set
  RESEND_KEY?: string; // switches emails on (services/messages.ts)
  EMAIL_DAILY_LIMIT?: string; // emails a day, 100 when not set
  WHATSAPP_TOKEN?: string; // these two together switch WhatsApp messages on
  WHATSAPP_NUMBER_ID?: string;
  WHATSAPP_DAILY_LIMIT?: string; // each one costs money: 100 a day when not set
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  CF_API_TOKEN?: string; // read-only Account Analytics, for the usage check
  CF_ACCOUNT_ID?: string;
}

export type Via = 'web' | 'mcp';
/** Everyone with an account is a member. A `broker` is a partner an admin named: they file agreements handed to them (services/rentals.ts). */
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
    public status: 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500 | 503,
    public code: string,
    message: string,
    public detail?: unknown,
  ) {
    super(message);
  }
}
