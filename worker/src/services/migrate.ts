import type { Env } from '../env';

/**
 * The Worker keeps its own database schema up to date, so a deploy never needs a wrangler login or API token.
 * Migrations are the files in /migrations, embedded at build time (scripts/build-worker.mjs, vitest.config.ts).
 * Same bookkeeping table as `wrangler d1 migrations apply` (d1_migrations), so the two never disagree.
 *
 * Rules for migration files: plain statements ending in `;`, `--` comments on their own line or at the end of a line,
 * no triggers and no `;` inside strings (statements are split on `;`). Each file runs as one atomic batch.
 */
declare const __MIGRATIONS__: { name: string; sql: string }[];

export interface Migration {
  name: string;
  sql: string;
}

/** Split a migration file into statements (drops `--` comments). */
export function splitSql(sql: string): string[] {
  return sql
    .split('\n')
    .map((l) => l.replace(/--.*$/, ''))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function applyMigrations(db: D1Database, migrations: Migration[]): Promise<string[]> {
  await db
    .prepare('CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)')
    .run();
  const rows = await db.prepare('SELECT name FROM d1_migrations').all<{ name: string }>();
  const done = new Set(rows.results.map((r) => r.name));
  const applied: string[] = [];
  for (const m of [...migrations].sort((a, b) => a.name.localeCompare(b.name))) {
    if (done.has(m.name)) continue;
    try {
      // The bookkeeping row goes first in the same atomic batch: if another instance got here first, its row makes this batch fail whole.
      await db.batch([db.prepare('INSERT INTO d1_migrations (name) VALUES (?)').bind(m.name), ...splitSql(m.sql).map((s) => db.prepare(s))]);
      applied.push(m.name);
    } catch (e) {
      const raced = await db.prepare('SELECT 1 AS x FROM d1_migrations WHERE name = ?').bind(m.name).first();
      if (!raced) throw e;
    }
  }
  return applied;
}

let ready: Promise<unknown> | null = null;

/** Runs once per Worker instance (two small D1 reads); concurrent requests share the same promise. */
export function ensureSchema(env: Env) {
  ready ??= applyMigrations(env.DB, __MIGRATIONS__).catch((e) => {
    ready = null; // try again on the next request
    throw e;
  });
  return ready;
}
