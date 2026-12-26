import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';

await applyD1Migrations(env.DB, (env as any).TEST_MIGRATIONS);
import { beforeEach } from 'vitest';

// Storage is shared between tests in a file, so start each test from an empty database.
beforeEach(async () => {
  await env.DB.batch(['messages', 'proofs', 'handovers', 'notices', 'police', 'partners', 'move_ticks', 'move_plans', 'money_marks', 'money_lines', 'papers', 'rental_people', 'rentals', 'details', 'audit', 'photos', 'listings', 'users'].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
});
