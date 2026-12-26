import type { Env } from '../env';
import { overdueHomes } from './admin';
import { audit } from './audit';
import { forgetOld, later, tellOwner } from './messages';
import { checkUsage } from './usage';

/**
 * Called daily by .github/workflows/tick.yml (Pages has no scheduler). It changes no home:
 * it reports live homes nobody confirmed for 30 days (an admin sees the same list) and the use of the free limits. The GitHub job
 * fails, so Aman gets GitHub's e-mail, when a limit is near. Once messages are switched on, it also asks each owner of such a home
 * once whether it is still free (services/messages.ts).
 */
export async function tick(env: Env) {
  const overdue = await overdueHomes(env);
  const confirmDue = overdue.map(({ slug, title, since }) => ({ slug, title, since })); // no owner's address: this goes to a GitHub job
  // A Worker on the free plan can call out 50 times in one run: enough until that many homes fall silent at once.
  later(env, () => Promise.all(overdue.map((h) => tellOwner(env, null, h.id, 'still_free'))));
  await forgetOld(env);
  const usage = await checkUsage(env);
  await audit(env, null, 'tick', null, { confirmDue: confirmDue.length, usage: usage.configured ? (usage as any).worst : 'not-configured' });
  return { confirmDue, usage };
}
