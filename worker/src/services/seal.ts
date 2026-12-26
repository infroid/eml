// Encryption for everything an agreement needs to know about people: ID details, the terms, the papers.
// D1 and KV are encrypted by Cloudflare already. This second lock means that a database export, a dashboard login or a
// leaked API token shows nothing without DATA_KEY, a Pages secret. Losing DATA_KEY loses the data (docs/deploy.md).
import { type Env, HttpError } from '../env';
import { b64url, fromB64url } from '../util';

/** Requests, drafts and papers are switched on by setting DATA_KEY (32+ characters). */
export const agreementsOn = (env: Env) => (env.DATA_KEY?.length ?? 0) >= 32;

const VERSION = 1;
const keys = new Map<string, Promise<CryptoKey>>();
function keyOf(env: Env) {
  if (!agreementsOn(env)) throw new HttpError(503, 'not_ready', 'Agreements are not switched on yet. Please try again later.');
  let k = keys.get(env.DATA_KEY!);
  if (!k) {
    k = crypto.subtle.digest('SHA-256', new TextEncoder().encode(`eml-data-v1:${env.DATA_KEY}`)).then((raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']));
    keys.set(env.DATA_KEY!, k);
  }
  return k;
}
const params = (iv: Uint8Array, about: string) => ({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(about) }) as AesGcmParams;

/** `about` names the row it belongs to (`details:<user>`): a sealed value copied to another row does not open there. */
export async function sealBytes(env: Env, bytes: Uint8Array, about: string): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = new Uint8Array(await crypto.subtle.encrypt(params(iv, about), await keyOf(env), bytes as BufferSource));
  const out = new Uint8Array(13 + box.length);
  out[0] = VERSION;
  out.set(iv, 1);
  out.set(box, 13);
  return out;
}
export async function openBytes(env: Env, sealed: Uint8Array, about: string): Promise<Uint8Array> {
  const key = await keyOf(env);
  try {
    if (sealed[0] !== VERSION) throw new Error('unknown version');
    return new Uint8Array(await crypto.subtle.decrypt(params(sealed.slice(1, 13), about), key, sealed.slice(13) as BufferSource));
  } catch (e) {
    console.error('cannot open sealed data', about.split(':')[0], (e as Error).name);
    throw new HttpError(500, 'sealed', 'We could not read this. Nothing is lost: please tell us.');
  }
}

export const seal = async (env: Env, value: unknown, about: string) => b64url(await sealBytes(env, new TextEncoder().encode(JSON.stringify(value)), about));
export const unseal = async <T>(env: Env, sealed: string, about: string): Promise<T> => JSON.parse(new TextDecoder().decode(await openBytes(env, fromB64url(sealed), about)));
