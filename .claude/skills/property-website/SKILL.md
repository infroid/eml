---
name: property-website
description: Build, update, preview and publish the portfolio website (index plus one page per property) from properties/*/property.json. Use after any property data or media change, or when changing the site design.
---

# Property website: build and publish

The site is generated from data; never hand-edit HTML in `dist/`.

```
properties/<slug>/property.json  ─┐
properties/<slug>/media/images/  ─┼─> site/build.mjs ─> dist/index.html
site/site.config.json            ─┤                     dist/<slug>/index.html
site/assets/styles.css, app.js   ─┘                     dist/<slug>/media/images/*
                                                        dist/sitemap.xml
push to master ─> .github/workflows/portfolio.yml ─> GitHub Pages
```

## What each property page shows

Hero (cover photo or tower drawing with the unit's floor lit) with rent card and
WhatsApp button, key-facts strip, description and highlights, photo mosaic with
lightbox, YouTube walkthrough (click-to-load, privacy-enhanced), home details and
lease terms, society amenities and project facts, map with nearby places, enquiry
band. Empty fields are hidden or shown as "coming soon"; nothing private is published.

## Steps

1. **Check data first.** `npm run validate`. Fix errors before building.
2. **Build.** `npm run build` (validates, then writes `dist/`).
3. **Preview.** `npm run dev` and open `http://localhost:4173/` and
   `http://localhost:4173/<slug>/`. In a cloud session, screenshot with Playwright at
   1360 px and 390 px widths and check:
   - no horizontal scroll at 390 px
   - hero text readable over the cover photo
   - rent card, facts strip and lease terms show the right numbers
   - gallery opens, arrows work, video plays
   - WhatsApp link opens with the prefilled message
4. **Per-property look.** Set `theme.accent` (light mode) and `theme.accentDark` (dark
   mode) in property.json. Pick a deep colour with 4.5:1 contrast against white for
   `accent`, and a light tint of the same hue for `accentDark`. Match the society's own
   branding: `secondary` (highlight), `ink` (deep colour for the dark bands), `motif`
   (`track` draws running-track lanes for sports-themed societies) and a short `tagline`.
   The page also renders `tenantGuide` as a "Moving in" section when it is filled.
5. **Site-wide changes.** Edit `site/site.config.json` (name, tagline, intro, baseUrl),
   `site/assets/styles.css` (tokens at the top) or `site/build.mjs` (markup). Keep:
   - one stylesheet and one small script, inlined; no frameworks
   - accessible: alt text, focus outlines, reduced-motion, colour contrast
   - JSON-LD (`Apartment` + `Offer`) and Open Graph tags for link previews
6. **Publish.** Commit on a branch and open a PR. Merging to `master` runs
   `.github/workflows/portfolio.yml`, which validates, builds and deploys to GitHub
   Pages. First time only: repo Settings > Pages > Source: "GitHub Actions".
   The public URL is `site.config.json > baseUrl` + `<slug>/`.
7. **Share.** Post the property URL in the listing descriptions (`rental-listing` skill)
   and WhatsApp replies.

## Done when

- `npm run build` passes and `dist/<slug>/index.html` exists.
- Screenshots at desktop and phone widths look right.
- The Pages deploy job is green and the live URL loads.
