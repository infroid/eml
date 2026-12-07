---
name: rental-listing
description: List a property for rent on the portals (99acres, MagicBricks, NoBroker, Housing.com), Facebook (Marketplace and local flat groups) and the society app (MyGate), change price across every channel, keep listings fresh, and track status and leads in properties/<slug>/listings/listings.json. Use when a property is ready to list, when the owner changes rent, to refresh/renew listings, or to take them down once rented.
---

# Rental listing on portals, Facebook and the society app

## Platforms and why

| Platform | Why it is in the five | Owner posting |
|---|---|---|
| 99acres | Largest property portal by traffic; strong in Pune | Free owner listing, paid boosts optional |
| MagicBricks | #2 portal; strong rental search and owner filters | Free owner listing, paid plans optional |
| NoBroker | Owner-to-tenant only; tenants who want no brokerage | Free; paid plans add relationship manager |
| Housing.com | Big rental audience, good map search, shares inventory with PropTiger | Free owner listing |
| Facebook Marketplace (+ local rental groups) | Free, direct, very active for Hinjewadi/IT-corridor tenants and flatmates | Free; see "Facebook groups" below |
| MyGate (society app) | Reaches residents of the same society and their contacts | Free; app-only, owner posts from phone (see "MyGate" below) |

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
  area → a portal's super built-up field takes `unit.superBuiltUpAreaSqft` and when a portal has both a super built-up and another area field, fill both (owner wants both figures shown everywhere); any other area field takes `unit.carpetWithBalconiesSqft` when set, always labelled "carpet incl. balconies" (owner does not want the bare carpet figure shown); put it in the portal's built-up or area field, never in a strict RERA carpet-area field: that field takes `unit.carpetAreaSqft` only after the owner agrees to publish the bare carpet figure, whether the field is required or optional; if they decline, leave an optional field blank and skip the portal when it is required; with no balcony figure, use `unit.carpetAreaSqft`, floor / total → `unit.floor` / `unit.totalFloors`,
  furnishing → `unit.furnishing`, bathrooms/balconies → `unit.*`, parking →
  `unit.parking`, rent / deposit → the owner-approved price for that channel (default
  `rental.expectedRent` / `rental.securityDeposit`; see "Pricing per channel"),
  maintenance → `rental.maintenanceMonthly`, available from → `rental.availableFrom`,
  tenant type → `rental.preferredTenants`, age / possession → `unit.possessionDate`,
  amenities → `amenities.*`, address → `location.address` (never `private.flatNumber`).
- **Never publish:** flat number, agreement price, loan, PAN, or any location claim not
  checked on Google Maps (e.g. "opposite <IT park>", an unbuilt metro line).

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
7. Facebook: post on Marketplace (Property for rent), then the local groups (see below).
8. Once the new ad is confirmed live, delete any older ad for the same flat in the same
   place (same portal account, Marketplace, or same group) so tenants see one price.
   Posting once in each of several groups is fine.

## Pricing per channel

- The owner sets rent per channel; never pick it yourself. The website always shows
  `rental.expectedRent` / `rental.securityDeposit`. Each platform's actual price goes in
  its `listings.json` entry as `rentListed` (portal cards on the site never show it).
  Use that channel price in the form and in the description text for that channel.
- When the owner says "everywhere", that means every channel in listings.json: site,
  each portal, Facebook (Marketplace post and every group post), MyGate, and the
  WhatsApp/ad text files. Make a checklist of all of them before starting.
- Deposit: keep the same number of months as before unless the owner says otherwise,
  and say that you assumed it.
- A rent the owner rules out for one channel (e.g. a higher Facebook price) is a
  per-channel decision: record it in that entry's `notes`.

## Changing price on every channel

1. Ask before an edit that sends an ad back to review if a lead is waiting on it.
2. Edit each live channel first (portal quirks below). For portals, open the public page
   and confirm the new rent and deposit show. Edit Facebook posts too, and update the
   shared text files (portal ad, Facebook, WhatsApp, MyGate); tell the owner to change
   the MyGate post in the app.
3. Then open one PR: property.json (`rental.*`, `lastUpdated`), market-research
   `recommendation` (dated `reasoning` line), listings.json (`notes`, one `log` entry
   per platform with `action: "price-change"`). Set `rentListed` only for channels
   confirmed showing the new price; for one still in review or delayed (NoBroker up to
   12 hours), keep the old `rentListed` and say "pending ₹X" in `notes`, then update it
   once live. Merge only on the owner's word, so the site doesn't show a new price
   while portals show the old one.

## Portal edit quirks

- **99acres:** edit page `editproperty/basicdetails?action=edit&prop_id=<id>`. Rent is in
  "Property Profile" > Rent Details; deposit is in "Other details". Clear fields with
  End + Backspace (select-all can leave stray digits); check the words under the field
  ("Seventy Thousand"). "Save and Continue" shows "saved successfully". Adding a video
  needs a terms declaration ticked: ask the owner first.
- **NoBroker:** `property/manage/rent/<id>/rental`. Change Expected Rent and Deposit,
  then Save & Continue through each step to Schedule and press "Finish Posting". If it
  fails, "Available All Day" got unticked: tick it again. Changes go live within 12 hours.
  The public URL keeps the first price in its slug; that's fine.
- **Housing.com:** Seller dashboard > Listings > pencil icon opens the details page with
  Monthly Rent and Security Deposit (Custom). Continue saves it and sends it to a short
  review. Don't use the "Cost" form a direct edit URL can open (that is the sale form).
  The dashboard's "lower your rent" nudge only lowers. Re-uploaded photos are rejected
  as duplicates; don't work around it.
- All portals: never enter passwords or OTPs; ask the owner to sign in.

## Facebook groups

1. Find groups with the owner's Facebook search: "<locality> flats", "flat and flatmates
   <city>", "rent without brokers <city>". Keep groups near the property; drop far areas.
   Save the list (name, link, public/private, members) to project files and show the owner.
2. Join after the owner's yes. Private groups need admin approval. Membership questions:
   answer truthfully as the owner (owner, not a broker, renting own flat); ask the owner
   for anything you don't know.
3. Skip any group that asks for money (never pay for a group), bans owner posts, or is
   buy-and-sell only (it only allows "Sell something" listings).
4. Post the shared Facebook text with 4-5 photos. Contact is WhatsApp only through a
   `https://wa.me/<number>?text=<prefilled message>` link; no "call me". Drop links
   where a group bans them only if the group allows a WhatsApp number in the text;
   otherwise skip that group.
5. Pace about one post every 12 minutes to avoid spam limits. Some posts wait for
   admin approval; note that.
6. Log every group in listings.json (`facebook-groups` entry and one `log` line per group
   with the group id and status). The `facebook-groups` platform value needs the schema
   change from PR #14; until that is merged, `npm run validate` rejects it.
7. Repost or bump only after asking the owner each time.

## MyGate

- MyGate listings are app-only (the website is the society admin dashboard). Write the
  paste-ready text (type, rent, deposit, area, floor, description, site link, contact)
  to project files; the owner posts it from the phone.
- It has no public URL, so add a `mygate` entry to listings.json with `url: null`
  (status `live` once the owner confirms). The site shows no card for it.

## Maintenance

- Every 3–4 days while listed: refresh/repost on 99acres, MagicBricks and Housing
  ("Refresh" or edit-and-save moves it up), bump the Facebook post. Update
  `lastRefreshedOn`.
- Every 2 weeks: record `leads` per platform. If under 5 total leads in 2 weeks, re-run
  `rental-market-research` and suggest a price change to the owner.
- Rent changed: follow "Changing price on every channel".
- **Rented:** mark each listing rented/removed on every platform, set status `removed`,
  set property `status: "rented"`, rebuild the site. Log the date and final rent.

## Done when

- Every chosen channel is `live` (or has a logged reason why not), with URLs in
  listings.json where the platform has one.
- The site's "Listed on" section shows each live portal that has a URL.
- property.json `status` is `listed` and the website shows "Available".
