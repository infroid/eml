---
name: property-website
description: Build, update, preview and publish the portfolio website (index plus one page per property) from properties/*/property.json. Use after any property data or media change, or when changing the site design.
---

# Property website: build and publish

The site is generated from data; never hand-edit HTML in `dist/`.

```
properties/<slug>/property.json  ─┐                     dist/index.html              home (tenants): pick city + type
  (category, location.address.city)│                     dist/owners/                 owners page + WhatsApp join
properties/<slug>/media/images/  ─┼─> site/build.mjs ─> dist/<city>/                 city: category tiles + all listings
site/site.config.json            ─┤                     dist/<city>/<category>/      filter page (search, filters, sort)
  (cities, categories, community) │                     dist/<slug>/ (+ media/)      one page per property
site/assets/styles.css, app.js   ─┘                     dist/listings.json           listings index, dist/sitemap.xml
push to master ─> Cloudflare Pages (easymylease.in) + GitHub Pages mirror
```

## Site map and conventions

- **Static only, no backend.** The build turns every property into one record of
  `dist/listings.json` and renders the cards into each page. `app.js` filters and sorts
  those cards in the browser; filter state is kept in the URL (`?bhk=2&max=30000&sort=low`)
  so a filtered view can be shared. Without JS every card and tile is still a plain link.
- **City** = `location.address.city` (slugified: `pune`, `goa`). **Category** = `property.category`:
  `residential`, `commercial`, `pg-coliving`, `holiday-home`, `plot-land` (missing = residential).
- `site.config.json > cities[]` lists each city and which categories it shows. Every
  city × category gets a page even when empty; empty pages show an "opening soon" card with a
  tenant WhatsApp enquiry button and an "Own one? List it" link, so they look intentional. A property in a city or category
  not in the config is still built (with a console warning); add it to the config afterwards.
- **WhatsApp groups are for owners only.** Invite links live in `site.config.json > community`
  (`communityUrl`, `ownersUrl`, `groups["<city>-<category>"]`) and appear **only on `/owners/`**.
  Null falls back to a WhatsApp chat with `contactWhatsapp` asking to be added. Never show a
  group or community join link on tenant pages (home, city, category, property). Tenants get a
  WhatsApp enquiry instead ("Hi, I'm looking for ... in <city>"), and empty categories say
  "opening soon" with that enquiry button. Never put a group link on the site that the owner has not shared.
- Property slugs must not equal a city slug or `owners` (the build stops if they do).
- To add a **city**: add it to `cities[]`. To add a **category**: add it to `categories[]`
  (slug, name, icon, blurb), to the schema enum `category`, and to the cities that show it.

## What each property page shows

Hero (cover photo or tower drawing with the unit's floor lit) with rent card and
WhatsApp button, key-facts strip, description and highlights, photo mosaic with
lightbox, YouTube walkthrough (click-to-load, privacy-enhanced), home details and
lease terms, society amenities and project facts, map with nearby places, enquiry
band. Empty fields are hidden or shown as "coming soon"; nothing private is published.
"Listed on" / "Also listed on" come from `listings/listings.json`: only entries with
`status: "live"` and an `https://` `url` get a card, and cards say "View listing" (never the portal's
rent, which may differ from the site price). App-only channels (MyGate) have no card.

## Steps

1. **Check data first.** `npm run validate`. Fix errors before building.
2. **Build.** `npm run build` (validates, then writes `dist/`).
3. **Preview.** `npm run dev` and open `http://localhost:4173/`, `/<city>/<category>/`,
   `/owners/` and `/<slug>/`. In a cloud session, screenshot with Playwright at
   1360 px and 390 px widths and check:
   - home: city switch shows that city's category tiles; counts are right
   - filter page: search, each filter, sort and "Clear" change the cards; the URL updates
     and reloading it restores the filters; empty categories show the "opening soon" card and no group links
   - no horizontal scroll at 390 px
   - hero text readable over the cover photo
   - rent card, facts strip and lease terms show the right numbers
   - gallery opens, arrows work, video plays
   - WhatsApp link opens with the prefilled message
4. **Per-property look.** The page is photo-first with few words: hero photo + price,
   icon facts, room-filtered photos, video, icon tiles, rent cards, map. Set
   `theme.accent` (deep colour, 4.5:1 against white; default green) and `theme.accentDark`
   (light tint for dark mode). Fill `theme.flatFeatures` and `theme.societyFeatures` with
   `{icon, label}` tiles (2-3 words each; icon names are in `site/assets/icons.mjs`).
   Long details (`tenantGuide`, full specs) go in folded sections at the bottom.
5. **Site-wide changes.** Edit `site/site.config.json` (name, tagline, intro, baseUrl),
   `site/assets/styles.css` (tokens at the top) or `site/build.mjs` (markup). Keep:
   - one stylesheet and one small script, inlined; no frameworks
   - accessible: alt text, focus outlines, reduced-motion, colour contrast
   - JSON-LD (`Apartment` + `Offer`) and Open Graph tags for link previews
6. **Publish.** Commit on a branch and open a PR. Merging to `master` runs
   Cloudflare Pages (project `easymylease`, live at https://easymylease.in/) and
   `.github/workflows/portfolio.yml` (GitHub Pages mirror). The public URL is
   `site.config.json > baseUrl` + `<slug>/`.
7. **Share.** Post the property URL in the listing descriptions (`rental-listing` skill)
   and WhatsApp replies.

## Done when

- `npm run build` passes and `dist/<slug>/index.html` exists.
- The property appears on `/<city>/<category>/` and in `dist/listings.json`.
- Screenshots at desktop and phone widths look right.
- The Pages deploy job is green and the live URL loads.
