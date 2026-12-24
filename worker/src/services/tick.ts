import type { Env } from '../env';
import { audit } from './audit';
import { CONFIRM_EVERY_DAYS, pauseStale } from './listings';
import { checkUsage } from './usage';

/**
 * Called daily by .github/workflows/tick.yml (Pages has no scheduler). Sends nothing to anyone:
 * it pauses live listings nobody confirmed for 37 days and reports the rest, and the GitHub job fails (so Aman gets GitHub's e-mail) when a limit is near.
 */
export async function tick(env: Env) {
  const paused = await pauseStale(env);
  const cutoff = new Date(Date.now() - CONFIRM_EVERY_DAYS * 86_400_000).toISOString();
  const { results } = await env.DB.prepare(
    "SELECT l.slug, l.title, u.email, COALESCE(l.last_confirmed_at, l.published_at) AS since FROM listings l JOIN users u ON u.id = l.owner_id WHERE l.status = 'published' AND COALESCE(l.last_confirmed_at, l.published_at) < ? ORDER BY since LIMIT 100",
  )
    .bind(cutoff)
    .all<{ slug: string; title: string; email: string; since: string }>();
  const usage = await checkUsage(env);
  await audit(env, null, 'tick', null, { paused: paused.length, confirmDue: results.length, usage: usage.configured ? (usage as any).worst : 'not-configured' });
  return { paused, confirmDue: results, usage };
}
