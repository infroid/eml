// The MCP server. Anybody's AI may search, open a home and check a rent. Every other tool calls the same services as the
// web API with the signed-in person as the actor, so an AI assistant can do what its user can do on the web, and no more.
// No tool publishes a home, posts to a portal or messages anyone. Approval is web-only (permissions.ts).
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { type Actor, type Env, HttpError } from './env';
import { MAIL_WORDS } from './mail-words';
import { ListingInput, ListingPatch, MovePlan, SearchFilters, CATEGORIES, FURNISHING, SORTS } from './schemas';
import {
  archiveListing, confirmStillAvailable, createListing, getListingForActor, myListings, searchPublic, setAvailability, submitListing,
  suggestRent, updateListing, waitingHomes, MAX_PHOTO_BYTES,
} from './services/listings';
import { later, tellAdmins } from './services/messages';
import { planOf, setPlan } from './services/move-in';
import { addPhoto, deletePhoto } from './services/photos';
import { fromB64url, readUpTo } from './util';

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

/** https only on every hop, and an oversized or unbounded response is cut off early. */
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
  const bytes = await readUpTo(res.body, MAX_PHOTO_BYTES);
  if (!bytes) throw new HttpError(413, 'too_large', 'Image is too large');
  return bytes;
}

export const READ = 'mcp:read', WRITE = 'mcp:write';
/** What a tool asks of the person: nothing, or an account that allowed reading or writing. index.ts asks for the sign-in. */
const NEEDS = {
  search_homes: null, get_home: null, fair_rent: null,
  my_homes: READ, waiting: READ,
  create_home: WRITE, update_home: WRITE, add_photo: WRITE, remove_photo: WRITE, send_for_review: WRITE, set_status: WRITE, remove_home: WRITE,
  set_move_in_steps: WRITE,
} as const;
type Tool = keyof typeof NEEDS;
/** The permission a call needs. A tool that does not exist needs none: the server says so by itself. */
export const needs = (tool: unknown) => (Object.hasOwn(NEEDS, String(tool)) ? NEEDS[tool as Tool] : null);

/** A home by its slug, its id, or the address of its page. */
const homeKey = (s: string) => s.trim().replace(/^(https?:\/\/[^/]+)?\/l\//, '').replace(/[/?#].*$/, '').replace(/\.md$/, '');

/** `review`: the person allowed this app, by name, to read the homes that wait for review (oauth-ui.ts). */
export function buildMcpServer(env: Env, actor: Actor | null, scopes: string[], review = false) {
  const server = new McpServer(
    { name: 'easymylease', title: 'EaseMyLease', version: '0.2.0', websiteUrl: env.BASE_URL },
    {
      instructions:
        'EaseMyLease lists homes for rent in India, straight from the people who own them, free for both sides. ' +
        'search_homes, get_home and fair_rent need no account. The other tools act for the signed-in person, on their own homes only: draft, edit, add photos, send for review, and write down the steps that follow a registered rent agreement. ' +
        'No tool publishes a home, posts it elsewhere or contacts anyone: a person approves every home in the web app. ' +
        'A value the owner has not given stays empty; rent, area and RERA numbers are never guessed. The owner\'s phone and flat number are private unless the owner publishes the phone.',
    },
  );
  const read = { readOnlyHint: true, openWorldHint: false };
  const mutate = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
  const destroy = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };
  const me = () => {
    if (!actor) throw new HttpError(401, 'sign_in', 'Sign in to EaseMyLease first');
    return actor;
  };
  const link = (path: string) => new URL(path, env.BASE_URL).href;

  /** Without an account every member tool is still listed, so an assistant can offer it: calling one starts the sign-in. */
  function tool<S extends z.ZodRawShape>(name: Tool, title: string, description: string, inputSchema: S, annotations: typeof read, act: (args: z.infer<z.ZodObject<S>>) => Promise<unknown>) {
    const need = NEEDS[name];
    if (actor && need && !scopes.includes(need)) return; // the person did not allow it
    // How ChatGPT learns which tools work without an account.
    const securitySchemes = [...(need ? [] : [{ type: 'noauth' }]), { type: 'oauth2', scopes: need ? [need] : [READ] }];
    server.registerTool(name, { title, description, inputSchema, annotations, _meta: { securitySchemes } }, ((args: z.infer<z.ZodObject<S>>) => run(() => act(args))()) as any);
  }

  tool('search_homes', 'Search homes for rent',
    'Search the homes that are open now. Returns 20 at a time with rent, carpet area, furnishing, the day it is free and a link to its page. Rent limits count maintenance.',
    {
      city: z.string().optional(), category: z.enum(CATEGORIES).optional(), bedrooms: z.number().int().optional(),
      furnishing: z.enum(FURNISHING).optional(), min_rent: z.number().int().optional().describe('Rupees a month'), max_rent: z.number().int().optional().describe('Rupees a month'),
      q: z.string().optional().describe('An area, a society or words from the title'),
      sort: z.enum(SORTS).optional().describe('new = newest first, rent = lowest monthly cost, size = largest carpet area, space = most carpet area for the money, ready = free soonest, az = city, area and society from A to Z'), page: z.number().int().optional(),
    }, read, async (args) => {
      const r = await searchPublic(env, SearchFilters.parse(args));
      return { ...r, results: r.results.map((h) => ({ ...h, url: link(`/l/${h.slug}`), cover: h.cover && link(h.cover) })) };
    });

  tool('get_home', 'Open a home',
    'Everything about one home: size, rent, deposit, terms, amenities, photos and how to reach the owner. For your own home, in any state, also its private fields, what is still missing, and its move-in steps with their revision.',
    { home: z.string().describe('The slug, the id or the address of its page') }, read, async ({ home }) => {
      const { scope, listing } = await getListingForActor(env, actor, homeKey(home));
      return { scope, ...(scope === 'owner' ? { move_in: await planOf(env, listing.id) } : {}), listing: { ...listing, url: link(`/l/${listing.slug}${scope === 'owner' && (listing.status !== 'published' || listing.edit) ? '/preview' : ''}`), photos: listing.photos.map((p) => ({ ...p, url: link(p.url) })) } };
    });

  tool('fair_rent', 'Check a fair rent',
    'The rent range of similar homes on EaseMyLease, live or already let, in one city and size, narrowed by area and furnishing when there are enough. Says how many homes it rests on. Not a market survey.',
    { city: z.string(), bedrooms: z.number().int(), locality: z.string().optional(), furnishing: z.enum(FURNISHING).optional() }, read, async (q) => {
      const r = await suggestRent(env, q);
      return { ...r, comparables: r.comparables.map(({ slug, ...h }) => (h.status === 'published' ? { ...h, url: link(`/l/${slug}`) } : h)) };
    });

  tool('my_homes', 'My homes',
    'Your homes as you last left them: state, review note, what is still missing before review, whether a change to a live home waits for approval (edit: "waiting" or "sent_back"), and whether it is time to confirm that it is still free (confirmDue). get_home has the rest.',
    {}, read, async () => (await myListings(env, me())).map((h) => ({
      id: h.id, slug: h.slug, title: h.title, status: h.status, edit: h.edit, reviewNote: h.reviewNote, missing: h.missing, confirmDue: h.confirmDue,
      rent: h.rental.expectedRent ?? null, photos: h.photos.length, updatedAt: h.updatedAt,
    })));

  if (actor?.role === 'admin' && review) {
    tool('waiting', 'Homes that wait for review',
      'For admins: the homes and changes that wait, oldest first, as they would look on the site, with the checks already done. Read only. Approving and sending back happen in the web app.',
      {}, read, async () => ({ review_at: link('/app/#/admin'), homes: await waitingHomes(env, me()) }));
  }

  tool('create_home', 'Draft a home',
    'Makes a private draft. Only the title is required; update_home adds the rest. Up to 10 homes for each person.',
    ListingInput.partial().required({ title: true }).shape, mutate, (args) => createListing(env, me(), args));

  tool('update_home', 'Change a home',
    'Changes the fields you give. On an approved home, rent, deposit, negotiable and the available date change at once, and so does hiding the phone number. Any other change waits (edit: "waiting") until an admin approves it, and tenants keep seeing the approved version.',
    { home_id: z.string(), changes: ListingPatch }, mutate, ({ home_id, changes }) => updateListing(env, me(), home_id, changes));

  tool('add_photo', 'Add a photo',
    'Takes image_base64 (JPEG, PNG or WebP, up to 2 MB) or an https image_url. On an approved home the photo waits for approval. Rooms: living, bedroom, kitchen, bathroom, balcony, view, entry, other.',
    { home_id: z.string(), image_base64: z.string().optional(), image_url: z.string().optional(), room: z.string().optional(), alt: z.string().optional() }, mutate, async (a) => {
      if (!!a.image_base64 === !!a.image_url) throw new HttpError(400, 'invalid_input', 'Give exactly one of image_base64 or image_url');
      const owner = me();
      const bytes = a.image_base64 ? fromB64url(a.image_base64.replace(/^data:[^,]+,/, '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')) : await fetchImage(a.image_url!);
      return addPhoto(env, owner, a.home_id, bytes, { room: a.room, alt: a.alt });
    });

  tool('remove_photo', 'Remove a photo',
    'Removes one photo from your home. On an approved home tenants see it until an admin approves the change.',
    { home_id: z.string(), photo_id: z.string() }, destroy, ({ home_id, photo_id }) => deletePhoto(env, me(), home_id, photo_id));

  tool('send_for_review', 'Send for review',
    'Sends a complete draft, or a change that was sent back, to an admin. It goes live only after they approve it in the web app. If something is missing, it says what.',
    { home_id: z.string() }, mutate, async ({ home_id }) => {
      const home = await submitListing(env, me(), home_id);
      later(env, () => tellAdmins(env, me(), home.id));
      return home;
    });

  tool('set_status', 'Set the state of a home',
    'Works at once on a home that was approved before: paused, rented, or available to open it again. "still_free" answers the 30-day question on a live home (confirmDue) and never opens a closed one. Never publishes something new.',
    { home_id: z.string(), to: z.enum(['available', 'still_free', 'paused', 'rented']) }, mutate,
    ({ home_id, to }) => (to === 'still_free' ? confirmStillAvailable(env, me(), home_id) : setAvailability(env, me(), home_id, to)));

  tool('set_move_in_steps', 'Set the steps for moving in and out',
    'Writes down what has to happen for this home once a rent agreement is registered, in order: who does it, by when and how. For example, every tenant registers in the society\'s app, and the owner emails the society office. A step with phase "out" is for when the tenants leave, and its due day counts from the last day (-7 is a week before). ' +
    'Replaces the whole list, so read it with get_home first (move_in) and give back its revision; leave the revision out only when there is no list yet. The next agreement takes a copy. One that is registered already keeps its own steps, which only its owner changes, in the web app. ' +
    `In an email, never write names or dates of tenants: ${MAIL_WORDS.map((w) => `{${w}}`).join(', ')} are filled in from the agreement, and {tenants} on a line of its own becomes a numbered list. The owner sends it from their own mail app; nothing is sent from here. Ask the owner for an address or a link you do not know.`,
    { home_id: z.string(), steps: MovePlan, revision: z.string().optional() }, mutate, async ({ home_id, steps, revision }) => {
      const { title, ...plan } = await setPlan(env, me(), home_id, steps, revision);
      return { home: title, ...plan, see_at: link(`/app/#/move-in/${home_id}`) };
    });

  tool('remove_home', 'Remove a home',
    'Takes the home off your list and off the site.',
    { home_id: z.string() }, destroy, ({ home_id }) => archiveListing(env, me(), home_id));

  return server;
}

/** Stateless: a fresh server and transport per request, JSON responses, no sessions to store. */
export async function handleMcp(request: Request, env: Env, actor: Actor | null, scopes: string[], review = false) {
  const server = buildMcpServer(env, actor, scopes, review);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}
