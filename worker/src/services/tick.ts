import type { Env } from '../env';
import { overdueHomes } from './admin';
import { audit } from './audit';
import { checkUsage } from './usage';

/**
 * Called daily by .github/workflows/tick.yml (Pages has no scheduler). It changes no home and sends nothing to anyone:
 * it reports live homes nobody confirmed for 30 days (an admin sees the same list) and the use of the free limits. The GitHub job
 * fails, so Aman gets GitHub's e-mail, when a limit is near. Homes are paused only once owners can be reminded by e-mail.
 */
export async function tick(env: Env) {
  const confirmDue = await overdueHomes(env);
  const usage = await checkUsage(env);
  await audit(env, null, 'tick', null, { confirmDue: confirmDue.length, usage: usage.configured ? (usage as any).worst : 'not-configured' });
  return { confirmDue, usage };
}
