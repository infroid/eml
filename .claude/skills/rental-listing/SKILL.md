---
name: rental-listing
description: List a property for rent on the five chosen platforms (99acres, MagicBricks, NoBroker, Housing.com, Facebook Marketplace), keep listings fresh, and track status and leads in properties/<slug>/listings/listings.json. Use when a property is ready to list, to refresh/renew listings, or to take them down once rented.
---

# Rental listing on five platforms

## Platforms and why

| Platform | Why it is in the five | Owner posting |
|---|---|---|
| 99acres | Largest property portal by traffic; strong in Pune | Free owner listing, paid boosts optional |
| MagicBricks | #2 portal; strong rental search and owner filters | Free owner listing, paid plans optional |
| NoBroker | Owner-to-tenant only; tenants who want no brokerage | Free; paid plans add relationship manager |
| Housing.com | Big rental audience, good map search, shares inventory with PropTiger | Free owner listing |
| Facebook Marketplace (+ local rental groups) | Free, direct, very active for Hinjewadi/IT-corridor tenants and flatmates | Free; post in 2–3 local groups too |

Not chosen: Square Yards and Makaan (mostly sale/brokers; Makaan mirrors Housing),
Quikr Homes (low current traffic), OLX (spam-heavy for rentals). Revisit yearly.

## Preconditions

These apply to a **first publication** on a platform. Refreshing, renewing or
taking down an existing listing (even while the property is back in `draft`) only
needs the owner's go-ahead.

- `npm run check -- <slug>` is 100%, `status` is `ready`.
- `research/market-research.json` is under 90 days old and the owner confirmed
  `rental.expectedRent`.
- The website page is live (`property-website` skill), so each listing can link to it.

## Listing pack (prepare once, reuse everywhere)

Generate from property.json and save nothing new to the repo except listings.json:

- **Title (≤ 70 chars):** "<BHK> <furnishing> flat for rent in <Project>, <Locality>"
- **Description (≤ 1,500 chars):** summary, unit facts (area, floor, facing, parking),
  furnishing items, society amenities (top 6), commute (top 3 nearby with km), terms
  (rent, deposit, maintenance, available from, preferred tenants), "No brokerage, owner
  listed", website URL.
- **Photos:** cover first, then the `media.images` order. Upload 10–20 where allowed.
- **Video:** the YouTube walkthrough URL where the form accepts one.
- **Field map** (what each form asks → property.json path): BHK → `unit.configuration`,
  area → a portal's super built-up field takes `unit.superBuiltUpAreaSqft` (1,287 for Kohinoor, owner-stated) and when a portal has both a super built-up and another area field, fill both (owner wants both figures shown everywhere); any other area field takes `unit.carpetWithBalconiesSqft` when set, always labelled "carpet incl. balconies" (owner does not want the bare carpet figure shown); put it in the portal's built-up or area field, never in a strict RERA carpet-area field: that field takes `unit.carpetAreaSqft` only after the owner agrees to publish the bare carpet figure, whether the field is required or optional; if they decline, leave an optional field blank and skip the portal when it is required; with no balcony figure, use `unit.carpetAreaSqft`, floor / total → `unit.floor` / `unit.totalFloors`,
  furnishing → `unit.furnishing`, bathrooms/balconies → `unit.*`, parking →
  `unit.parking`, rent → `rental.expectedRent`, deposit → `rental.securityDeposit`,
  maintenance → `rental.maintenanceMonthly`, available from → `rental.availableFrom`,
  tenant type → `rental.preferredTenants`, age / possession → `unit.possessionDate`,
  amenities → `amenities.*`, address → `location.address` (never `private.flatNumber`).

## Steps per platform

Posting publishes the owner's phone number and details. **Get the owner's go-ahead
before submitting each platform's form** (one approval can cover all five).

1. Log in as the owner. Use the owner's browser session (Claude in Chrome when
   available); never create accounts or enter passwords on the owner's behalf. If a
   login or OTP is needed, ask the owner to do that step.
2. Choose "Owner" (not agent/broker), "Rent", "Residential apartment".
3. Fill every field from the field map, except a strict carpet-area field the owner has not agreed to fill (see Area above). Pick the closest option when a value is a
   range; do not invent missing values, ask instead.
4. Upload photos, paste title and description, add the video URL.
5. Before submitting, screenshot the filled form and show the owner. Submit only after yes.
6. Record in `listings/listings.json`: `status` (pending-review/live), `listingId`,
   `url`, `plan`, `postedOn`, `expiresOn` (if shown), `rentListed`; append to `log`.
7. Facebook: post on Marketplace (Property for rent), then share in 2–3 local groups the
   owner is a member of (e.g. Hinjewadi / Wakad flats and flatmates). Log each group.

## Maintenance

- Every 3–4 days while listed: refresh/repost on 99acres, MagicBricks and Housing
  ("Refresh" or edit-and-save moves it up), bump the Facebook post. Update
  `lastRefreshedOn`.
- Every 2 weeks: record `leads` per platform. If under 5 total leads in 2 weeks, re-run
  `rental-market-research` and suggest a price change to the owner.
- Rent changed: update property.json first, then every live listing, then `rentListed`.
- **Rented:** mark each listing rented/removed on every platform, set status `removed`,
  set property `status: "rented"`, rebuild the site. Log the date and final rent.

## Done when

- All five platforms are `live` (or a logged reason why not), with URLs in listings.json.
- property.json `status` is `listed` and the website shows "Available".
