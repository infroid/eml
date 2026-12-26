import { z } from 'zod';
import { MAIL_WORDS, bracesIn, isMailWord } from './mail-words';

const str = (max: number) => z.string().trim().max(max);
const money = z.number().int().min(0).max(100_000_000);
const percent = (max: number) => z.number().min(0).max(max);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD');
const phone = z.string().regex(/^\+?[0-9]{10,15}$/, 'digits only, 10-15, optional leading +');

export const CATEGORIES = ['residential', 'commercial', 'pg-coliving', 'holiday-home', 'plot-land'] as const;
export const FURNISHING = ['unfurnished', 'semi-furnished', 'fully-furnished'] as const;
export const PLATFORMS = ['99acres', 'magicbricks', 'nobroker', 'housing', 'facebook', 'other'] as const;

// Same field names as schema/property.schema.json, so a D1 listing round-trips to a property.json.
// Strict objects: an AI assistant that misspells a field gets an error instead of silent data loss.
export const ListingInput = z.strictObject({
  title: str(120).min(5),
  summary: str(200).nullable(),
  description: str(5000).nullable(),
  category: z.enum(CATEGORIES),
  highlights: z.array(str(120)).max(12),
  location: z
    .strictObject({
      city: str(60),
      locality: str(80),
      society: str(80).nullable(),
      line: str(200).nullable(),
      pincode: z.string().regex(/^\d{6}$/).nullable(),
      mapsUrl: z.url({ protocol: /^https$/ }).nullable(),
    })
    .partial(),
  unit: z
    .strictObject({
      configuration: str(30),
      bedrooms: z.number().int().min(0).max(20),
      bathrooms: z.number().int().min(0).max(20),
      carpetAreaSqft: z.number().min(0).max(100_000),
      floor: z.number().int().min(-5).max(150),
      totalFloors: z.number().int().min(0).max(150),
      furnishing: z.enum(FURNISHING),
      furnishingItems: z.array(str(80)).max(40),
    })
    .partial(),
  rental: z
    .strictObject({
      expectedRent: money,
      securityDeposit: money,
      maintenanceMonthly: money.nullable(),
      maintenanceIncluded: z.boolean(),
      availableFrom: date,
      leaseTermMonths: z.number().int().min(1).max(120),
      negotiable: z.boolean(),
      petsAllowed: z.boolean().nullable(),
      preferredTenants: z.array(str(30)).max(6),
    })
    .partial(),
  amenities: z.strictObject({ society: z.array(str(60)).max(40), unit: z.array(str(60)).max(40) }).partial(),
  videos: z.array(z.strictObject({ youtubeId: z.string().regex(/^[A-Za-z0-9_-]{11}$/), title: str(120).optional() })).max(5),
  portalLinks: z.array(z.strictObject({ platform: z.enum(PLATFORMS), url: z.url({ protocol: /^https$/ }) })).max(8),
  // Private: never shown publicly unless publishPhone is true (and the listing was approved).
  contact: z.strictObject({ name: str(80), phone: phone, publishPhone: z.boolean() }).partial(),
  flatNumber: str(40).nullable(),
  notes: str(2000).nullable(),
});
export type ListingInput = z.infer<typeof ListingInput>;

export const ListingPatch = ListingInput.partial();
export type ListingPatch = z.infer<typeof ListingPatch>;

export const CreateListing = ListingInput.partial().required({ title: true });

// In the web app the owner also drops a pin. Assistants have no such field: they would guess the place, or look it up.
const degrees = (min: number, max: number) => z.number().min(min).max(max).transform((n) => Math.round(n * 1e5) / 1e5); // to a metre
const Pin = z.strictObject({ lat: degrees(6, 38), lng: degrees(68, 98), about: z.boolean() }); // India
export const WebListingPatch = ListingPatch.extend({ location: ListingInput.shape.location.extend({ pin: Pin.nullable().optional() }).optional() });
export const WebCreateListing = WebListingPatch.required({ title: true });

// A blank form field arrives as '' and must mean "no filter", not 0.
const blankToUndefined = (v: unknown) => (isObj(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '')) : v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** How search results are ordered: newest first, lowest rent, largest carpet area, most carpet area for the money, ready soonest, or city and area from A to Z. */
export const SORTS = ['new', 'rent', 'size', 'space', 'ready', 'az'] as const;
const filters = z.object({
  city: z.string().trim().max(60).optional(),
  category: z.enum(CATEGORIES).optional(),
  bedrooms: z.coerce.number().int().min(0).max(20).optional(),
  furnishing: z.enum(FURNISHING).optional(),
  min_rent: z.coerce.number().int().min(0).optional(),
  max_rent: z.coerce.number().int().min(0).optional(),
  q: z.string().trim().max(80).optional(),
  sort: z.enum(SORTS).default('new'),
  page: z.coerce.number().int().min(1).max(500).default(1),
});
export const SearchFilters = z.preprocess(blankToUndefined, filters);
export type SearchFilters = z.infer<typeof SearchFilters>;
/** The part of the map somebody searched: "south,west,north,east" in degrees. */
const Box = z.string().regex(/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/).transform((s) => s.split(',').map(Number)).refine(([s, w, n, e]) => s < n && w < e);
/** The same search on /browse, which can also show it on the map. */
export const BrowseFilters = z.preprocess(blankToUndefined, filters.extend({ box: Box.optional(), view: z.enum(['map']).optional() }));
export type Search = SearchFilters & { box?: number[] };

export const LISTING_STATUS = ['draft', 'submitted', 'published', 'rejected', 'paused', 'rented', 'archived'] as const;
export type ListingStatus = (typeof LISTING_STATUS)[number];

// ---------- agreements (services/rentals.ts) ----------

/** An Aadhaar number has 12 digits, starts at 2 or higher, and its last digit is a Verhoeff check digit. */
const D = ['0123456789', '1234067895', '2340178956', '3401289567', '4012395678', '5987604321', '6598710432', '7659821043', '8765932104', '9876543210'];
const P = ['0123456789', '1576283094', '5803796142', '8916043527', '9453126870', '4286573901', '2793806415', '7046913258'];
const isAadhaar = (n: string) => [...n].reverse().reduce((c, d, i) => Number(D[c][Number(P[i % 8][Number(d)])]), 0) === 0;
const hasAadhaar = (s: string) => [...s.matchAll(/(?<!\d|\+)([2-9]\d{3})[\s-]?(\d{4})[\s-]?(\d{4})(?!\d)/g)].some((m) => isAadhaar(m[1] + m[2] + m[3]));
/** Free text about people. We promise never to keep an Aadhaar number, so one that is typed here is refused. */
const words = (max: number) => str(max).refine((s) => !hasAadhaar(s), 'Leave out Aadhaar numbers. Nobody needs them here.');
/** The number on a payment receipt. One in ten UPI references would pass for an Aadhaar number, so these are not checked for one. */
const reference = str(80);

export const Address = z.strictObject({
  line: words(200).min(5),
  city: words(60).min(2),
  taluka: words(60),
  district: words(60).min(2),
  state: words(40).min(2),
  pincode: z.string().regex(/^[1-9]\d{5}$/, 'six digits'),
  policeStation: words(80),
}).partial();
export const Email = z.string().trim().toLowerCase().pipe(z.email().max(120));
const pan = z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'like ABCDE1234F');
/** What an agreement needs to know about one person. Typed by that person. */
export const Details = z.strictObject({
  name: words(80).min(2),
  age: z.number().int().min(18).max(110),
  gender: z.enum(['female', 'male', 'other']),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'ten digits'),
  pan,
  noPan: z.boolean(),
  email: Email, // where notices under an agreement go
  home: Address,
  now: Address.nullable(), // where they live today, when that is another place
  work: words(120),
  kin: z.strictObject({ name: words(80).min(2), age: z.number().int().min(1).max(120), relation: words(30).min(2) }).partial(),
}).partial();
export type Details = z.infer<typeof Details>;

/** A day that exists: the end of an agreement is worked out from it. */
const day = date.refine((d) => new Date(`${d}T00:00:00Z`).getTime() > 0 && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d), 'no such day');

export const SLOTS = ['morning', 'afternoon', 'evening'] as const;
/** People who will live there and do not sign: "Anaya Kale, daughter". */
const residents = z.array(words(80).min(2)).max(10);
export const Wish = z.strictObject({ moveIn: day, months: z.number().int().min(1).max(60), note: words(600), others: residents }).partial();
export type Wish = z.infer<typeof Wish>;

export const DEPOSIT_BY = ['bank', 'cheque', 'cash'] as const;
export const PAID_BY = ['upi', 'bank', 'cheque', 'cash'] as const;
/** Another owner, or the person who signs for the owner. Typed by the owner, who asks them first. */
const Side = Details.pick({ name: true, age: true, gender: true, phone: true, pan: true, noPan: true, home: true }).extend({ as: z.enum(['owner', 'attorney']), deed: words(120).optional() });
export type Side = z.infer<typeof Side>;
export const Terms = z.strictObject({
  premises: z.strictObject({
    parking: str(80), flat: str(40), floor: z.number().int().min(-5).max(150), building: str(80), areaSqft: z.number().min(50).max(100_000),
    road: str(120), address: str(200), surveyNumber: str(40), village: str(60), taluka: str(60), district: str(60), state: str(40),
    pincode: z.string().regex(/^[1-9]\d{5}$/, 'six digits'), policeStation: str(80), municipal: z.boolean(),
  }).partial(),
  start: day,
  months: z.number().int().min(1).max(60),
  rent: money.min(1),
  yearlyRise: percent(50), // after each 12 months, inside the period
  dueDay: z.number().int().min(1).max(28),
  lateInterest: percent(24), // a year, on money that either side pays late
  deposit: money,
  depositPaid: z.array(z.strictObject({ amount: money.min(1), on: day, by: z.enum(PAID_BY), ref: reference.optional() })).max(6), // before the draft was written
  depositBy: z.enum(DEPOSIT_BY), // how the rest is paid
  refundDays: z.number().int().min(0).max(60),
  maintenanceBy: z.enum(['owner', 'tenant']),
  maintenance: money, // a month, if the tenants pay it
  repairLimit: money.max(100_000), // small repairs up to this are for the tenants
  others: residents,
  pets: z.boolean(),
  ownerAbroad: z.boolean(), // not resident in India for income tax
  side: z.array(Side).max(4),
  witnesses: z.array(z.strictObject({ name: words(80).min(2), address: words(200).min(5) })).max(2),
  lockIn: z.number().int().min(0).max(60),
  notice: z.number().int().min(0).max(6),
  renewalPercent: percent(50),
  items: z.array(words(160)).max(60),
  extra: z.array(words(800)).max(15),
  costsBy: z.enum(['owner', 'tenant', 'both']),
  place: str(60),
}).partial();
export type Terms = z.infer<typeof Terms>;
export const PAID_FOR = ['deposit', 'rent', 'refund', 'other'] as const;
export const Payment = z.strictObject({ what: z.enum(PAID_FOR), amount: money.min(1), on: day, by: z.enum(PAID_BY), ref: reference.optional(), note: words(200).optional() });
export type Payment = z.infer<typeof Payment>;
export const DEDUCT_FOR = ['rent', 'bills', 'damage', 'other'] as const;
/** What the owner keeps back from the deposit. No money moves, so there is no way it was paid, but there is always a reason. */
export const Deduction = z.strictObject({ what: z.literal('deduction'), why: z.enum(DEDUCT_FOR), amount: money.min(1), on: day, note: words(200).min(3) });
export type Deduction = z.infer<typeof Deduction>;
const fee = money.nullable().default(null);
/** What a partner broker does and asks for. An admin writes it down as the broker said it. */
export const Offer = z.strictObject({
  registers: z.boolean(), police: z.boolean(),
  fees: z.strictObject({ registration: fee, police: fee, both: fee }),
  charges: z.boolean().default(false),
  includes: words(200).nullable().default(null),
}).refine((o) => o.registers || o.police, { path: ['registers'], message: 'Pick at least one service' });
/** What somebody says to a line of the record of payments (services/deposit.ts). */
export const Answer = z.strictObject({ id: z.string().min(1).max(100), say: z.enum(['yes', 'no', 'keep', 'strike']), note: words(300).optional() });
export type Answer = z.infer<typeof Answer>;
export const Registration = z.strictObject({ number: str(60).min(3), on: day });
export const PAPER_KINDS = ['agreement', 'index2', 'police', 'other'] as const;
export type PaperKind = (typeof PAPER_KINDS)[number];
export const Visit = z.strictObject({ on: day, slot: z.enum(SLOTS) });

// ---------- leaving (services/exit.ts) ----------

/** The last day somebody names, with their reason if they want to give one. */
export const Notice = z.strictObject({ lastDay: day, why: words(400).optional() });
export const NoticeAnswer = z.strictObject({ id: z.string().max(60), say: z.enum(['yes', 'no']), note: words(400).optional() });
/** What the agreement on paper says about leaving. The owner writes it down for an agreement that was added by hand. */
export const LeaveFacts = Terms.pick({ notice: true, lockIn: true, refundDays: true }).required();
/** How the home was handed over. `note` is what the side that saves it says; the rest belongs to both. */
export const Handover = z.strictObject({
  on: day, keys: words(200).optional(), note: words(1500).optional(),
  meters: z.array(z.strictObject({ name: words(40).min(2), reading: words(40).min(1) })).max(8),
});
export type Handover = z.infer<typeof Handover>;

// ---------- steps for moving in and out (services/move-in.ts) ----------

/** Whose step it is: the owner's, every tenant's for themselves, or one tenant's for all of them. */
export const MOVE_BY = ['owner', 'each', 'one'] as const;
const template = (min: number, max: number) => words(max).min(min).refine((s) => bracesIn(s).every(isMailWord), `Braces can hold only these: ${MAIL_WORDS.map((w) => `{${w}}`).join(', ')}`);
export const MoveStep = z.strictObject({
  title: words(100).min(3).describe('What has to be done, like "Register in the society\'s app"'),
  by: z.enum(MOVE_BY).describe('owner = the owner, each = every tenant for themselves, one = any one tenant for all of them'),
  phase: z.literal('out').optional().describe('"out" for a step when the tenants leave. Leave it out for a step when they move in'),
  due: z.number().int().min(-90).max(90).optional().describe('Days from the first day of the agreement, or from the last day of the stay for a step with phase "out": -3 is three days before it, 0 the day itself. Leave it out when there is no date'),
  note: words(600).optional().describe('How to do it, in a few plain sentences'),
  link: z.url({ protocol: /^https$/ }).max(300).optional(),
  mail: z.strictObject({
    to: Email, copyTenants: z.boolean().optional().describe('Put the tenants in copy'), subject: template(3, 200), body: template(10, 3000),
  }).optional().describe('Only on a step of the owner: an email they send from their own mail app. We never send it. Words in braces are filled in from each agreement'),
}).refine((s) => !s.mail || s.by === 'owner', { path: ['mail'], message: 'Only a step of the owner can hold an email' });
export type MoveStep = z.infer<typeof MoveStep>;
export const MAX_MOVE_STEPS = 30; // moving in and moving out together
export const MovePlan = z.array(MoveStep).max(MAX_MOVE_STEPS);
/** The same in an agreement, where a step that stays keeps its id. */
export const DealPlan = z.array(MoveStep.safeExtend({ id: z.string().max(40).optional() })).max(MAX_MOVE_STEPS);
