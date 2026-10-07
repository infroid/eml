export type Json = Record<string, unknown>;
export class SafeError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}
export function object(value: unknown): Json {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new SafeError('VALIDATION_FAILED');
  return value as Json;
}
export function string(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) throw new SafeError('VALIDATION_FAILED');
  return value;
}
export function uuid(value: unknown): string {
  const s = string(value);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s)) throw new SafeError('VALIDATION_FAILED');
  return s;
}
export function phone(value: unknown): string {
  const s = string(value).replace(/[\s()-]/g, '');
  if (!/^\+[1-9][0-9]{7,14}$/.test(s)) throw new SafeError('VALIDATION_FAILED');
  return s;
}
export function b64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new SafeError('PROOF_REQUIRED');
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4-value.length%4)%4)), (c) => c.charCodeAt(0));
}
async function hmacKey(secret: string): Promise<CryptoKey> {
  if (secret.length < 32) throw new SafeError('GATE_UNRESOLVED', 503);
  return await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), {name:'HMAC',hash:'SHA-256'}, false, ['sign','verify']);
}
export async function digestPhone(value: string, secret: string): Promise<string> {
  const digest = await crypto.subtle.sign('HMAC', await hmacKey(secret), new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((n)=>n.toString(16).padStart(2,'0')).join('');
}
export async function signTicket(payload: Json, secret: string): Promise<string> {
  const encoded = b64(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), new TextEncoder().encode(encoded));
  return `${encoded}.${b64(new Uint8Array(signature))}`;
}
export async function verifyTicket(ticket: string, secret: string, now = Date.now()): Promise<Json> {
  const parts = ticket.split('.');
  if (parts.length !== 2 || !await crypto.subtle.verify('HMAC', await hmacKey(secret), unb64(parts[1]), new TextEncoder().encode(parts[0]))) throw new SafeError('AUTH_REQUIRED',401);
  const payload = object(JSON.parse(new TextDecoder().decode(unb64(parts[0]))));
  if (typeof payload.expires_at !== 'string' || !(Date.parse(payload.expires_at)>now)) throw new SafeError('PROOF_EXPIRED');
  uuid(payload.intent_id); uuid(payload.account_id); uuid(payload.session_id);
  return payload;
}
export function claimsAfterVerification(token: string, account: string): {sessionId:string; oauth:boolean} {
  const claims = object(JSON.parse(new TextDecoder().decode(unb64(token.split('.')[1]??''))));
  if (claims.sub !== account || claims.role !== 'authenticated' || claims.is_anonymous === true || typeof claims.exp !== 'number' || claims.exp*1000<=Date.now()) throw new SafeError('AUTH_REQUIRED',401);
  return {sessionId:uuid(claims.session_id),oauth:Array.isArray(claims.amr) && claims.amr.some((a:unknown)=>object(a).method==='oauth')};
}
export function assertSignedUv(credential: Json): void {
  const bytes=unb64(string(object(credential.response).authenticatorData));
  if (bytes.length<37 || (bytes[32]&5)!==5) throw new SafeError('PROOF_REQUIRED');
}
export const safeCodes = new Set(['AUTH_REQUIRED','SETUP_REQUIRED','FORBIDDEN_OR_NOT_FOUND','VALIDATION_FAILED','STALE_VERSION','INVALID_TRANSITION','GATE_UNRESOLVED','OTP_BUDGET_EXCEEDED','PROOF_REQUIRED','PROOF_EXPIRED','PROOF_MISMATCH','IDEMPOTENCY_CONFLICT','DELIVERY_UNKNOWN','TEMPORARILY_UNAVAILABLE']);
export function response(value: unknown, status = 200): Response {
  return Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
export function failure(error: unknown): Response {
  return error instanceof SafeError ? response({error:{code:error.code}},error.status) : response({error:{code:'TEMPORARILY_UNAVAILABLE'}},503);
}
