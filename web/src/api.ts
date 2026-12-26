export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public detail?: any) {
    super(message);
  }
}

export async function api<T = any>(method: string, path: string, body?: unknown, raw?: Blob): Promise<T> {
  const headers: Record<string, string> = { 'X-EML': '1' };
  let payload: BodyInit | undefined;
  if (raw) payload = raw;
  else if (body !== undefined) (headers['Content-Type'] = 'application/json'), (payload = JSON.stringify(body));
  const res = await fetch(path, { method, headers, body: payload, credentials: 'same-origin' });
  const json: any = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, json?.error ?? 'error', json?.message ?? `Request failed (${res.status})`, json?.detail);
  return json as T;
}

/** Shrink in the browser before upload: keeps photos small so the free KV storage (1 GB) lasts. */
export async function shrink(file: File, maxEdge = 1600, quality = 0.82): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read this image'))), 'image/jpeg', quality));
}

export function youtubeId(input: string): string | null {
  const m = input.trim().match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{11})/) ?? input.trim().match(/^([A-Za-z0-9_-]{11})$/);
  return m ? m[1] : null;
}

export interface Me { signedIn: boolean; id?: string; email?: string; name?: string; role?: 'member' | 'broker' | 'admin'; /** Google's map is switched on. */ map?: boolean; /** Which kinds of message are switched on. */ messages?: { email: boolean; whatsapp: boolean } }
