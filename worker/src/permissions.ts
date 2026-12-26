// Every permission rule lives here. REST handlers and MCP tools both go through services that call these,
// so the web app and an AI assistant can never disagree about who may do what.
import { type Actor, HttpError } from './env';

/**
 * An admin may act on any listing, but only on the web. An AI assistant connected as an admin gets owner rights on
 * the admin's own listings and nothing more, because the consent screen promises "your listings".
 */
export function canEdit(a: Actor, ownerId: string) {
  return a.id === ownerId || (a.role === 'admin' && a.via === 'web');
}

/** Owner phone, flat number and notes. */
export function canSeePrivate(a: Actor, ownerId: string) {
  return a.id === ownerId || (a.role === 'admin' && a.via === 'web');
}

export function assertCanEdit(a: Actor, ownerId: string) {
  if (!canEdit(a, ownerId)) throw new HttpError(404, 'not_found', 'Listing not found'); // 404, not 403: do not reveal existence
}

/** What only the owner decides, admins included: what happens between the owner and the tenants. */
export function assertOwner(a: Actor, ownerId: string) {
  if (a.id !== ownerId) throw new HttpError(404, 'not_found', 'Listing not found');
}

/** Everything an admin decides, and every page about other people: an admin, on the web, in person. Never through an AI assistant. */
export function assertHumanAdmin(a: Actor) {
  if (a.role !== 'admin') throw new HttpError(403, 'admin_only', 'Admin only');
  if (a.via !== 'web') throw new HttpError(403, 'web_only', 'This is only possible in the web app, by a signed-in admin.');
}

/** An admin through any door. Only for reading what holds nothing private: the free limits, and the homes that wait (waitingHomes). */
export function assertAdmin(a: Actor) {
  if (a.role !== 'admin') throw new HttpError(403, 'admin_only', 'Admin only');
}

// ---------- agreements ----------

/** ID details, drafts and papers are for people, in the web app. An AI assistant gets none of them, whoever connected it. */
export function assertInPerson(a: Actor) {
  if (a.via !== 'web') throw new HttpError(403, 'web_only', 'Agreements and personal details are only in the web app.');
}

/** Which part somebody has in a deal. */
export type Part = 'owner' | 'tenant' | 'invited' | 'partner';
/**
 * The owner of the home, its tenants, and the partner while they file it. Nobody else, and that includes admins.
 * Somebody who was only invited sees who asked them, and nothing more until they accept.
 */
export function partIn(a: Actor, r: { ownerId: string; partnerId: string | null; status: string }, person?: { state: string }): Part | null {
  if (a.via !== 'web') return null;
  if (a.id === r.ownerId) return 'owner';
  if (person) return person.state === 'joined' ? 'tenant' : 'invited';
  if (a.id === r.partnerId && a.role === 'broker' && r.status === 'filing') return 'partner';
  return null;
}
