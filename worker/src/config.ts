import type { Env } from './env';
import { mapOn } from './services/map';
import { waysOn } from './services/messages';
import { agreementsOn } from './services/seal';

const set = (v: string | undefined) => !!v && v.length > 3 && v !== 'x';

/** Which settings are in place. Booleans only: this is shown on the public /api/health page, never the values. */
export function configStatus(env: Env) {
  return {
    googleSignIn: set(env.GOOGLE_CLIENT_ID) && set(env.GOOGLE_CLIENT_SECRET),
    sessionSecret: (env.SESSION_SECRET?.length ?? 0) >= 32,
    tickSecret: set(env.TICK_SECRET),
    agreements: agreementsOn(env),
    map: mapOn(env),
    ...waysOn(env),
    usageCheck: !!(env.CF_API_TOKEN && env.CF_ACCOUNT_ID),
  };
}
