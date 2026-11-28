# Property portfolio

Each folder is one rental property. Folders starting with `_` are templates and are skipped.

```
properties/
  _template/                      copied by `npm run new-property`
  <slug>/
    property.json                 all facts (schema/property.schema.json)
    media/images/*.jpg            photos, committed to the repo
    research/market-research.json rent comps, bands, recommendation
    listings/listings.json        status on the 5 rental platforms
```

Videos are YouTube links inside `property.json > media.videos`, not files.

## Lifecycle

```
new-property ─> property-details ─> rental-market-research ─> property-website ─> rental-listing
   (folder)      (facts + media)        (rent band)              (site page)        (5 platforms)
status:  draft ───────────────────────────────> ready ─────────────────────────────> listed ─> rented
```

## Add a second property

```
npm run new-property -- <project>-<city> "<Project name>" "<City>" "<State>"
```

Then ask Claude to run the `property-details` skill for it. Use `npm run check` to see what is
still missing for every property.
