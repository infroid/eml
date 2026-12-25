---
name: property-details
description: Add a new rental property or complete an existing one's details, media and sources in properties/<slug>/property.json. Use when the owner says "add a property", "fill in details", "add photos/video", or a property is not yet 100% complete.
---

# Property details: complete property.json and media

Goal: every property in `properties/<slug>/` has a `property.json` that passes
`npm run validate` and reaches 100% in `npm run check`, with photos in the repo and
videos as YouTube links. Facts are never guessed.

## Rules

- **Null means unknown.** Never fill a field with a guess. Leave it `null` and add a
  question to `openQuestions`.
- **Owner beats internet.** Unit-specific facts (BHK, area, floor, furnishing, rent,
  deposit, contact) come only from the owner. Project facts (RERA, towers, amenities,
  nearby places) can come from the internet.
- **Two sources or RERA.** Use a public project fact only when MahaRERA (or the state
  RERA site) shows it, or two independent listing sites agree. Record every source in
  `sources[]` with the fields it backs and today's date. If sources conflict, leave the
  field null and note the conflict in the source's `note`.
- **Privacy.** Flat number, owner notes and society contacts go in `private`, which is
  never published. `location.address.line` is society + road only.
- Update `lastUpdated` to today on every change.

## Steps

1. **Create or open the folder.**
   - New property: `npm run new-property -- <slug> "<Project name>" "<City>" "<State>"`.
   - Set `category` (`residential`, `commercial`, `pg-coliving`, `holiday-home`, `plot-land`)
     and `unit.propertyType`. City comes from `location.address.city`; together they decide
     which website page (`/<city>/<category>/`) and WhatsApp group the property belongs to.
     A new city also goes in `site/site.config.json > cities` (see `property-website`).
     Slug format: `<project>-<city>`, kebab-case (e.g. `kohinoor-sportsville-pune`).
     For a second unit in the same project add the configuration: `kohinoor-sportsville-2bhk-pune`.
   - Existing: run `npm run check -- <slug>` to see what is missing.

2. **Research project facts online** (WebSearch, then read pages):
   - MahaRERA search for the RERA number, towers, floors, possession date.
   - 99acres, MagicBricks, Housing.com, NoBroker, Square Yards, Housiey project pages
     for amenities, land area, nearby places with distances.
   - Google Maps for the society gate's latitude/longitude and the `mapsUrl`.
   - Fill `project.*`, `location.*`, `amenities.society` (keep amenities that 2+ sources
     list; plain names like "Swimming pool").
   - `location.nearby`: at least 5, covering work, school, hospital, shopping, transit.
     Use real distances from a source or Maps; else `distanceKm: null`.

3. **Ask the owner for unit facts in one message.** Copy the current `openQuestions`
   list, grouped and numbered, so they can answer inline. Always cover:
   - Configuration, bedrooms, bathrooms, balconies, carpet area (from agreement)
   - Tower, floor, total floors, facing, view
   - Furnishing level and item list
   - Parking (covered/open/two-wheeler)
   - Expected rent, deposit, maintenance (amount, included or not), available from
   - Preferred tenants, pets, non-veg
   - Contact name, phone, WhatsApp, whether to publish phone on the site
   - Photos and YouTube links
   When the owner has not decided rent, point them to the `rental-market-research` skill.

4. **Add media.**
   - Images go in `properties/<slug>/media/images/`, named
     `<room>-<n>.jpg` in kebab-case (e.g. `living-1.jpg`, `bedroom-2.jpg`, `view-1.jpg`).
   - Resize and strip EXIF/GPS before committing:
     `python3 scripts/optimize-images.py properties/<slug>/media/images/*.jpg`
     (long edge 2000 px, JPEG quality 80). Convert HEIC/PNG photos to .jpg first.
   - Add each to `media.images` with a descriptive `alt` ("Living room with east-facing
     balcony"), a `room`, and set `cover: true` on exactly one (best living room or view).
   - Order: cover, living, bedrooms, kitchen, bathrooms, balcony/view, society, floor plan.
   - Minimum 8 images. Videos: add `{ "youtubeId": "<11 chars>", "title", "kind" }`.
     The id is the `v=` value or the part after `youtu.be/`. Ask the owner to upload as
     Unlisted if they do not want it searchable.

5. **Write public copy.**
   - `title`: "<BHK> at <Project>, <Locality>" once BHK is known.
   - `summary`: one or two sentences, <= 200 chars, no superlatives.
   - `description`: 2–4 short paragraphs: the home, the society, the commute. Plain text.
   - `highlights`: 3–6 factual points a tenant would compare.

6. **Set status.** `draft` while anything is missing; `ready` when `npm run check` shows
   100%; `listed` once the `rental-listing` skill has it live; `rented` / `paused` as needed.

7. **Verify and hand off.**
   - `npm run validate && npm run check -- <slug>`
   - Remove answered items from `openQuestions`.
   - Commit on a branch: `property(<slug>): <what changed>`.
   - Next: `property-website` skill to rebuild the site.

## Done when

- `npm run validate` passes; `npm run check -- <slug>` shows 100% and no open questions.
- 8+ images (one cover), 1+ YouTube video, 5+ nearby places, 5+ amenities.
- Every internet fact has a `sources[]` entry.

## Media folder layout

```
properties/<slug>/media/
  images/                 web set used by the site (<room>-<n>.jpg, ≤2000 px, no EXIF)
  source/photos/<room>/   original photos, full resolution, EXIF/GPS stripped,
                          named <room>-NN.jpg; index.json maps each to its camera file
```

- Only `media/images/` is copied to the website.
- Videos are not stored in git. Upload the tour to YouTube (Unlisted is fine) and add
  its id to `media.videos`. Raw clips can be deleted once the YouTube upload is final.

## Tenant guide and theme

- `tenantGuide`: society charges tenants pay (amount, per, paidTo), the paperwork the
  society requires (rent agreement, police verification, app registration, ID card,
  vehicle sticker) and practical notes (timings, rules). Take these only from society
  notices in the owner's email or from the owner; set `checkedOn` to today. Re-check
  before each listing round because societies change charges.
- `tenantGuide.living`: "Living here" cards (icon, title, short factual lines) for gate and
  visitors, water and power, clubhouse, daily needs, house rules and safety. Only lasting
  facts from society notices; skip one-off events, vendor promotions and personal numbers.
  Date anything that may change (for example "opened 15 Dec 2026").
- `tenantGuide.contacts`: society and emergency contacts (security desks, office and facility
  manager, fire vendor, builder service mail, app support). Groups: emergency, security,
  office, fire, builder, app. Take them only from society notices; note the notice date in
  `sources`. They are shown publicly in an open "Society and emergency contacts" section, so
  leave out personal numbers (committee members, builder relationship managers) and anything
  from the builder dispute file. Re-check each listing round, since numbers change.
- `theme`: `flatFeatures` and `societyFeatures`: short labels (`{icon, label}`, label 2-3
  words) for the property page. `accent` colours are no longer used: every page shares one look.
