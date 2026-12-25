import { z } from 'zod';

const str = (max: number) => z.string().trim().max(max);
const money = z.number().int().min(0).max(100_000_000);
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

// A blank form field arrives as '' and must mean "no filter", not 0.
const blankToUndefined = (v: unknown) => (isObj(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '')) : v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** How search results are ordered: newest first, lowest rent, largest carpet area, or most carpet area for the money. */
export const SORTS = ['new', 'rent', 'size', 'space'] as const;
export const SearchFilters = z.preprocess(blankToUndefined, z.object({
  city: z.string().trim().max(60).optional(),
  category: z.enum(CATEGORIES).optional(),
  bedrooms: z.coerce.number().int().min(0).max(20).optional(),
  furnishing: z.enum(FURNISHING).optional(),
  min_rent: z.coerce.number().int().min(0).optional(),
  max_rent: z.coerce.number().int().min(0).optional(),
  q: z.string().trim().max(80).optional(),
  sort: z.enum(SORTS).default('new'),
  page: z.coerce.number().int().min(1).max(500).default(1),
}));
export type SearchFilters = z.infer<typeof SearchFilters>;

export const LISTING_STATUS = ['draft', 'submitted', 'published', 'rejected', 'paused', 'rented', 'archived'] as const;
export type ListingStatus = (typeof LISTING_STATUS)[number];
