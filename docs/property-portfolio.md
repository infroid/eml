# Property portfolio: how it works

The portfolio lives beside the EaseMyLease app specification and is independent of it.
It manages homes the owner rents out directly: their data, research, platform listings
and a public website.

## Pieces

| Path | Purpose |
|---|---|
| `properties/<slug>/` | One folder per property (see `properties/README.md`) |
| `schema/*.schema.json` | JSON Schemas for property, market research and listings |
| `scripts/validate.mjs` | Schema check + media files exist + slugs match |
| `scripts/check-completeness.mjs` | % complete and missing fields before listing |
| `scripts/new-property.mjs` | Scaffold a property from `_template` |
| `scripts/optimize-images.py` | Resize photos and strip EXIF/GPS |
| `site/` | Static site generator, styles, script, config |
| `.claude/skills/` | One skill per task (below) |
| `.github/workflows/portfolio.yml` | Validate + build on PRs; deploy to GitHub Pages on `master` |

## Skills (one per task)

| Task | Skill | Output |
|---|---|---|
| 1. Complete details and media | `property-details` | `property.json`, `media/images/` |
| 2. Website | `property-website` | `dist/` → GitHub Pages |
| 3. Rent research | `rental-market-research` | `research/market-research.json` |
| 4. List on platforms | `rental-listing` | `listings/listings.json` |

Platforms: 99acres, MagicBricks, NoBroker, Housing.com, Facebook Marketplace (+ local groups).
The reasoning is in the `rental-listing` skill.

## Data rules

- Unknown = `null`, never guessed. `npm run check` lists what is missing.
- Internet facts carry a `sources[]` entry; unit facts come from the owner.
- `private` is never published (flat number, notes).
- `x-requiredForListing` and `x-minimums` in the property schema define "complete".

## Commands

```
npm install
npm run validate          # schemas, media, slugs
npm run check             # completeness report
npm run build             # validate + generate dist/
npm run dev               # build + preview at http://localhost:4173
npm run new-property -- <slug> "<Project>" "<City>" "<State>"
```

## Hosting

Live site: https://easymylease.in/ (Cloudflare Pages project `easymylease`, built from
`master` with `npm run build`, output `dist`; domain registered at GoDaddy, DNS on
Cloudflare). The GitHub Pages workflow still deploys a mirror at
https://infroid.github.io/eml/. `site/site.config.json > baseUrl` sets canonical, Open
Graph and sitemap URLs.

## Site structure

| URL | Page |
|---|---|
| `/` | Home for tenants: City + Type search, city grid, latest homes (no WhatsApp) |
| `/owners/` | Owners: benefits, how it works, WhatsApp owners' community and groups (owners only) |
| `/<city>/` | City: category tiles and all its listings |
| `/<city>/<category>/` | Listings with search, filters (BHK, furnishing, max rent, pets) and sort |
| `/<slug>/` | One property |
| `/listings.json` | Generated index of all listings |

Categories: Residential, Commercial, PG & Co-living, Holiday homes, Plots & land.
Cities and WhatsApp group links are set in `site/site.config.json` (see the
`property-website` skill). WhatsApp appears only on `/owners/`.

Sample listings live in `properties/sample-<city>/` with `"sample": true` (no PII).
Remove them all with `npm run remove-samples`.
