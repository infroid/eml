---
name: property-website
description: Build, update, preview and publish the portfolio website (index plus one page per property) from properties/*/property.json. Use after any property data or media change, or when changing the site design.
---

# Property website: build and publish

The site is generated from data; never hand-edit HTML in `dist/`.

```
properties/<slug>/property.json  ─┐                     dist/index.html              home: search + open homes
  (category, location.address.city)│                     dist/owners/                 owners page + WhatsApp join
properties/<slug>/media/images/  ─┼─> site/build.mjs ─> dist/<city>/                 city: open homes, then rented ones
site/site.config.json            ─┤                     dist/<city>/<category>/      the same, one category
  (cities, categories, community) │                     dist/<slug>/ (+ media/)      one page per property
design/ (css, icons, parts)      ─┘                     dist/listings.json           listings index, dist/sitemap.xml
push to master ─> Cloudflare Pages (easymylease.in) + GitHub Pages mirror
```

## Site map and conventions

- **Look.** Every page is built from `design/` (read `design/README.md` first): same CSS, icons
  and parts as the listing pages (`worker/src/views.ts`) and the owner app. Change a part there,
  never inside one page.
- **Search** goes to `/browse`, which the Worker answers from the app's own listings. A home that is
  only in `properties/` has its page and its city page, but does not show up in search: add it to the app too.
  The home page also adds live homes from `/api/public/listings`.
- **City** = `location.address.city` (slugified: `pune`, `goa`). **Category** = `property.category`:
  `residential`, `commercial`, `pg-coliving`, `holiday-home`, `plot-land` (missing = residential).
- `site.config.json > cities[]` lists each city and which categories it shows. Every
  city × category gets a page even when empty; empty pages say so and offer a wider search and
  "List your home". A property in a city or category not in the config is still built (with a
  console warning); add it to the config afterwards.
- **WhatsApp is for owners only.** Invite links live in `site.config.json > community`
  (`communityUrl`, `ownersUrl`, `groups["<city>-<category>"]`) and appear **only on `/owners/`**.
  Null falls back to a WhatsApp chat with `contactWhatsapp` asking to be added. Tenant pages (home,
  city, category, property) carry no WhatsApp link, button or icon: tenants call the owner (only if
  `publishPhone`) or open the portal listing. Never put a group link on the site that the owner has not shared.
- Property slugs must not equal a city slug or a reserved path (the build stops if they do).
- To add a **city**: add it to `cities[]`. To add a **category**: add it to `categories[]`
  (slug, name, icon, blurb), to the schema enum `category`, and to the cities that show it.

## What each property page shows

Name and place, photo gallery with viewer, rent panel (rent, deposit, terms, call the owner, portal
links), facts, what stays in the home, videos (click to play), then folded sections: society,
distances, costs, papers, living here, useful numbers, map. Empty fields are hidden; nothing private is published.
Portal links come from `listings/listings.json`: only entries with `status: "live"` and an `https://`
`url` get a link, only while the home is open, and never with the portal's rent (it may differ from
the site price). App-only channels (MyGate) have no link.

## Steps

1. **Check data first.** `npm run validate`. Fix errors before building.
2. **Build.** `npm run build` (validates, then writes `dist/`).
3. **Preview.** `npm run dev` and open `http://localhost:4173/`, `/<city>/`, `/owners/` and
   `/<slug>/`. That server has files only: to check search and live homes, run
   `npm run build:pages`, then `npm run dev:worker`, and open `http://localhost:8788/`. In a cloud session, screenshot with
   Playwright at 1440 px and 390 px, in day and evening colours, and check:
   - no horizontal scroll at 390 px
   - rent panel and facts show the right numbers
   - gallery opens, arrows work, video plays
   - no WhatsApp anywhere except `/owners/`
4. **Per-property content.** Fill `theme.flatFeatures` and `theme.societyFeatures` with labels of
   2-3 words. Long details (`tenantGuide`, full specs) go in the folded sections.
5. **Site-wide changes.** Edit `site/site.config.json` (name, tagline, intro, baseUrl), `design/`
   (look and parts) or `site/build.mjs` (what goes on a page). Keep:
   - one stylesheet and one small script; no frameworks on public pages
   - accessible: alt text, focus outlines, reduced motion, colour contrast
   - JSON-LD (`Apartment` + `Offer`) and Open Graph tags for link previews
6. **Publish.** Commit on a branch and open a PR. Merging to `master` runs
   Cloudflare Pages (project `easymylease`, live at https://easymylease.in/) and
   `.github/workflows/portfolio.yml` (GitHub Pages mirror). The public URL is
   `site.config.json > baseUrl` + `<slug>/`.
7. **Share.** Post the property URL in the listing descriptions (`rental-listing` skill).

## Done when

- `npm run build` passes and `dist/<slug>/index.html` exists.
- The property appears on `/<city>/<category>/` and in `dist/listings.json`.
- Screenshots at desktop and phone widths look right.
- The Pages deploy job is green and the live URL loads.
