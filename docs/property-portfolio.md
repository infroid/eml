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

The workflow deploys `dist/` to GitHub Pages when `master` changes. One-time setup:
repo Settings > Pages > Source: GitHub Actions. GitHub Pages on a private repository
needs a paid GitHub plan; the published site itself is public. If Pages is not
available, `dist/` can be deployed as-is to Netlify, Cloudflare Pages or Vercel.
Update `site/site.config.json > baseUrl` to the final URL.
