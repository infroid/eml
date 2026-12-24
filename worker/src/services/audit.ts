import type { Actor, Env } from '../env';
import { now } from '../util';

export async function audit(env: Env, a: Actor | null, action: string, listingId: string | null, detail?: unknown) {
  await env.DB.prepare('INSERT INTO audit (at, actor_id, via, action, listing_id, detail) VALUES (?,?,?,?,?,?)')
    .bind(now(), a?.id ?? null, a?.via ?? 'system', action, listingId, detail === undefined ? null : JSON.stringify(detail).slice(0, 2000))
    .run();
}
