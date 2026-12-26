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
/** What a partner broker can do for a deal: register it, and tell the police. One broker may do both, or two do one each. */
export type Service = 'registration' | 'police';
/** What a deal says about its brokers. `policeId` is who tells the police, and `policeState` how far that is (services/police.ts). */
export interface Brokers { partnerId: string | null; status: string; policeId?: string | null; policeState?: string | null }
/**
 * The service that is a broker's to do right now, and with it what they see. The registration comes first and ends their
 * access. The police verification opens after it, for whoever was named for it, and ends when their report is in.
 */
export function serviceOf(a: Actor, r: Brokers): Service | null {
  if (a.via !== 'web' || a.role !== 'broker') return null;
  if (r.status === 'filing' && a.id === r.partnerId) return 'registration';
  if (r.status === 'registered' && a.id === r.policeId && r.policeState === 'open') return 'police';
  return null;
}
/**
 * The owner of the home, its tenants, and a partner while a service is theirs to do. Nobody else, and that includes admins.
 * Somebody who was only invited sees who asked them, and nothing more until they accept.
 */
export function partIn(a: Actor, r: { ownerId: string } & Brokers, person?: { state: string }): Part | null {
  if (a.via !== 'web') return null;
  if (a.id === r.ownerId) return 'owner';
  if (person) return person.state === 'joined' ? 'tenant' : 'invited';
  return serviceOf(a, r) && 'partner';
}
