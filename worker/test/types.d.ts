/// <reference types="@cloudflare/vitest-plugin/types" />
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    OAUTH_KV: KVNamespace;
    MEDIA: KVNamespace;
    TEST_MIGRATIONS: unknown;
  }
}
