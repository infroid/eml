// Every permission rule lives here. REST handlers and MCP tools both go through services that call these,
// so the web app and an AI assistant can never disagree about who may do what.
import { type Actor, HttpError } from './env';

export function canCreate(a: Actor) {
  return a.role === 'admin' || a.canList;
}

export function canEdit(a: Actor, ownerId: string) {
  return a.role === 'admin' || a.id === ownerId;
}

/** Owner phone, flat number and notes. */
export function canSeePrivate(a: Actor, ownerId: string) {
  return a.role === 'admin' || a.id === ownerId;
}

export function assertCanCreate(a: Actor) {
  if (!canCreate(a)) throw new HttpError(403, 'invite_only', 'Listing is invite-only for now. Ask Aman to enable your account.');
}

export function assertCanEdit(a: Actor, ownerId: string) {
  if (!canEdit(a, ownerId)) throw new HttpError(404, 'not_found', 'Listing not found'); // 404, not 403: do not reveal existence
}

/** Publishing, rejecting and user management: an admin, on the web, in person. Never through an AI assistant. */
export function assertHumanAdmin(a: Actor) {
  if (a.role !== 'admin') throw new HttpError(403, 'admin_only', 'Admin only');
  if (a.via !== 'web') throw new HttpError(403, 'web_only', 'Approving listings is only possible in the web app, by a signed-in admin.');
}

export function assertAdmin(a: Actor) {
  if (a.role !== 'admin') throw new HttpError(403, 'admin_only', 'Admin only');
}
