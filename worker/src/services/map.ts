// The map: whether it is on, how often it may be opened in a day, and what place of a home anyone may see.
import { type Env, HttpError } from '../env';

/** Google gives 10,000 map loads a month free (70,000 to accounts billed in India): 320 a day can never cost anything. */
const FREE_EVERYWHERE = 320;
export const mapOn = (env: Env) => (env.MAPS_KEY?.length ?? 0) > 20;
const dailyLimit = (env: Env) => {
  const n = Number.parseInt(env.MAPS_DAILY_LIMIT ?? '', 10);
  return Number.isNaN(n) ? FREE_EVERYWHERE : n;
};

/** Counts one map load and hands out the key, or refuses once the day is used up. Google's days end at midnight Pacific time. */
export async function openMap(env: Env, at = new Date()) {
  if (!mapOn(env)) throw new HttpError(404, 'map_off', 'The map is not switched on');
  const day = at.toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const row = await env.DB.prepare('INSERT INTO map_loads (day, n) SELECT ?1, 1 WHERE ?2 > 0 ON CONFLICT (day) DO UPDATE SET n = n + 1 WHERE n < ?2 RETURNING n').bind(day, dailyLimit(env)).first();
  if (!row) throw new HttpError(429, 'map_full', 'The map has been opened as often as it may be today');
  return { key: env.MAPS_KEY! };
}

/** Where the owner put the home. `about`: a house on its own, so only the area is shown. */
export interface Pin { lat: number; lng: number; about: boolean }
/** Squares of about 330 m. A house is never more than 240 m from the middle of its square, so the circle of 300 m on the
 *  map always holds it. The middle says nothing more about where in the square it is, however often the pin is moved. */
const SQUARE = 0.003;
const middle = (n: number) => Math.round((Math.floor(n / SQUARE) + 0.5) * SQUARE * 1e5) / 1e5;
export const shownPlace = (pin?: Pin | null) => (!pin ? { lat: null, lng: null } : pin.about ? { lat: middle(pin.lat), lng: middle(pin.lng) } : { lat: pin.lat, lng: pin.lng });
