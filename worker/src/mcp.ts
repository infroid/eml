// The MCP server. Tools call the same services as the web API, with the signed-in person as the actor,
// so an AI assistant can do exactly what its user can do on the web, and no more.
// No tool publishes a listing, posts to a portal or messages anyone. Approval is web-only (permissions.ts).
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { type Actor, type Env, HttpError } from './env';
import { assertAdmin } from './permissions';
import { ListingInput, ListingPatch, SearchFilters, CATEGORIES, FURNISHING, SORTS } from './schemas';
import {
  archiveListing, confirmStillAvailable, createListing, getListingForActor, getOwnerListing, myListings,
  searchPublic, setAvailability, submitListing, suggestRent, updateListing, MAX_PHOTO_BYTES,
} from './services/listings';
import { addPhoto, deletePhoto } from './services/photos';
import { checkUsage } from './services/usage';
import { fromB64url } from './util';

type Result = { content: { type: 'text'; text: string }[]; isError?: boolean };
const ok = (data: unknown): Result => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
const fail = (e: unknown): Result => {
  if (e instanceof HttpError) return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: e.code, message: e.message, detail: e.detail }) }] };
  console.error(e);
  return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: 'internal', message: 'Something went wrong' }) }] };
};
const run = (fn: () => Promise<unknown>) => async (): Promise<Result> => {
  try {
    return ok(await fn());
  } catch (e) {
    return fail(e);
  }
};

/** https only on every hop, and the body is read in chunks so an oversized or unbounded response is cut off early. */
async function fetchImage(url: string) {
  let u = new URL(url);
  let res: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    if (u.protocol !== 'https:') throw new HttpError(400, 'invalid_input', 'image_url must be https (including any redirect)');
    res = await fetch(u, { redirect: 'manual' });
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) {
      u = new URL(loc, u);
      continue;
    }
    break;
  }
  if (!res || (res.status >= 300 && res.status < 400)) throw new HttpError(400, 'invalid_input', 'Too many redirects');
  if (!res.ok || !res.body) throw new HttpError(400, 'invalid_input', `Could not fetch image (HTTP ${res.status})`);
  if (Number(res.headers.get('content-length') ?? 0) > MAX_PHOTO_BYTES) throw new HttpError(413, 'too_large', 'Image is too large');
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_PHOTO_BYTES) {
      await reader.cancel();
      throw new HttpError(413, 'too_large', 'Image is too large');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) (out.set(c, off), (off += c.length));
  return out;
}

export function buildMcpServer(env: Env, actor: Actor, scopes: string[]) {
  const server = new McpServer(
    { name: 'easymylease', version: '0.1.0' },
    {
      instructions:
        'EaseMyLease: rental listings. You act with the signed-in owner\'s own permissions. You can draft, edit, add photos and submit a listing for review. ' +
        'You cannot publish it, post it to portals or contact anyone: an admin approves each listing by hand in the web app. ' +
        'Unknown values stay empty: never guess rent, area or RERA numbers. Owner phone and flat number are private.',
    },
  );
  const write = scopes.includes('mcp:write');
  const read = { readOnlyHint: true, openWorldHint: false };
  const mutate = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

  server.registerTool('search_listings', {
    title: 'Search live listings',
    description: 'Search approved, live rental listings. Public fields only (no phone numbers unless the owner chose to publish one).',
    inputSchema: {
      city: z.string().optional(), category: z.enum(CATEGORIES).optional(), bedrooms: z.number().int().optional(),
      furnishing: z.enum(FURNISHING).optional(), min_rent: z.number().int().optional(), max_rent: z.number().int().optional(),
      q: z.string().optional().describe('Matches title, society or locality'),
      sort: z.enum(SORTS).optional().describe('new = newest first, rent = lowest monthly cost, size = largest carpet area, space = most carpet area for the money'), page: z.number().int().optional(),
    },
    annotations: read,
  }, (args) => run(async () => searchPublic(env, SearchFilters.parse(args)))());

  server.registerTool('get_listing', {
    title: 'Get a listing',
    description: 'Full details by slug or id. Your own listings (any status) include private fields and missing-field checks; others only if live.',
    inputSchema: { listing: z.string().describe('slug or id') },
    annotations: read,
  }, ({ listing }) => run(() => getListingForActor(env, actor, listing))());

  server.registerTool('my_listings', {
    title: 'My listings',
    description: 'Your listings as you last left them, with status, review note, missing fields, whether an edit to a live one waits for approval (edit: "waiting" or "sent_back"), and whether the 30-day "still available?" confirmation is due.',
    inputSchema: {},
    annotations: read,
  }, () => run(() => myListings(env, actor))());

  server.registerTool('check_listing', {
    title: 'Check a listing is complete',
    description: 'Lists the fields still missing before the listing can be submitted for review.',
    inputSchema: { listing_id: z.string() },
    annotations: read,
  }, ({ listing_id }) => run(async () => {
    const l = await getOwnerListing(env, actor, listing_id);
    return { status: l.status, readyToSubmit: l.missing.length === 0, missing: l.missing };
  })());

  server.registerTool('suggest_rent', {
    title: 'Suggest a rent range',
    description: 'Rent range from EML listings (live and rented) in the same city and BHK, narrowed by locality and furnishing when enough exist. States how many comparables back it. Not a market survey.',
    inputSchema: { city: z.string(), bedrooms: z.number().int(), locality: z.string().optional(), furnishing: z.enum(FURNISHING).optional() },
    annotations: read,
  }, (q) => run(() => suggestRent(env, q))());

  if (actor.role === 'admin') {
    server.registerTool('usage_report', {
      title: 'Free-tier usage today',
      description: 'Admin only. Account-wide Cloudflare usage against the free daily limits (shared with foundation).',
      inputSchema: {},
      annotations: read,
    }, () => run(async () => { assertAdmin(actor); return checkUsage(env); })());
  }

  if (!write) return server;

  server.registerTool('create_listing_draft', {
    title: 'Create a draft listing',
    description: 'Creates a private draft. Only title is required; add the rest with update_listing. Up to 10 listings per person.',
    inputSchema: ListingInput.partial().required({ title: true }).shape,
    annotations: mutate,
  }, (args) => run(() => createListing(env, actor, args))());

  server.registerTool('update_listing', {
    title: 'Update a listing',
    description: 'Change fields. On an approved listing, rent, deposit, negotiable and available-from change at once, and hiding the phone number too. Any other change waits (edit: "waiting") while tenants keep seeing the approved version, until an admin approves it.',
    inputSchema: { listing_id: z.string(), changes: ListingPatch },
    annotations: mutate,
  }, ({ listing_id, changes }) => run(() => updateListing(env, actor, listing_id, changes))());

  server.registerTool('add_photo', {
    title: 'Add a photo',
    description: 'Give image_base64 (JPEG/PNG/WebP, max 2 MB) or an https image_url. On an approved listing the photo waits for approval. Tag the room (living, bedroom, kitchen, bathroom, balcony, view, entry, other).',
    inputSchema: { listing_id: z.string(), image_base64: z.string().optional(), image_url: z.string().optional(), room: z.string().optional(), alt: z.string().optional() },
    annotations: mutate,
  }, (a) => run(async () => {
    if (!!a.image_base64 === !!a.image_url) throw new HttpError(400, 'invalid_input', 'Give exactly one of image_base64 or image_url');
    const bytes = a.image_base64 ? fromB64url(a.image_base64.replace(/^data:[^,]+,/, '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')) : await fetchImage(a.image_url!);
    return addPhoto(env, actor, a.listing_id, bytes, { room: a.room, alt: a.alt });
  })());

  server.registerTool('delete_photo', {
    title: 'Delete a photo', description: 'Removes one photo from your listing. On an approved listing tenants see it until an admin approves the change.',
    inputSchema: { listing_id: z.string(), photo_id: z.string() },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  }, ({ listing_id, photo_id }) => run(() => deletePhoto(env, actor, listing_id, photo_id))());

  server.registerTool('submit_listing_for_review', {
    title: 'Submit for review',
    description: 'Sends a complete draft, or an edit that was sent back, to the admin queue. It goes live only after an admin approves it in the web app. Fails with the list of missing fields if incomplete.',
    inputSchema: { listing_id: z.string() },
    annotations: mutate,
  }, ({ listing_id }) => run(() => submitListing(env, actor, listing_id))());

  server.registerTool('set_availability', {
    title: 'Set availability',
    description: 'Immediately pause, mark rented, or re-open a listing that was approved before. Never publishes something new.',
    inputSchema: { listing_id: z.string(), to: z.enum(['available', 'paused', 'rented']) },
    annotations: mutate,
  }, ({ listing_id, to }) => run(() => setAvailability(env, actor, listing_id, to))());

  server.registerTool('confirm_still_available', {
    title: 'Confirm still available',
    description: 'Answers the 30-day "is it still available?" check for a live listing.',
    inputSchema: { listing_id: z.string() },
    annotations: mutate,
  }, ({ listing_id }) => run(() => confirmStillAvailable(env, actor, listing_id))());

  server.registerTool('archive_listing', {
    title: 'Archive a listing', description: 'Removes a listing from your dashboard and from public view.',
    inputSchema: { listing_id: z.string() },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  }, ({ listing_id }) => run(() => archiveListing(env, actor, listing_id))());

  return server;
}

/** Stateless: a fresh server and transport per request, JSON responses, no sessions to store. */
export async function handleMcp(request: Request, env: Env, actor: Actor, scopes: string[]) {
  const server = buildMcpServer(env, actor, scopes);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}
