---
name: rental-market-research
description: Research the rental market for a property - comparable listings, rent bands by configuration and furnishing, recommended asking rent and deposit, demand and listing tips - and save it to properties/<slug>/research/market-research.json. Use before first listing, when rent is undecided, or every 3 months while listed.
---

# Rental market research

Output: `properties/<slug>/research/market-research.json`, valid against
`schema/market-research.schema.json`. Re-run if older than 90 days.

## Inputs

From `property.json`: project name, locality, `unit.configuration`,
`unit.carpetAreaSqft`, `unit.furnishing`, floor, facing, parking. If configuration
or furnishing is unknown, research every band for the project and leave
`recommendation.askingRent` null.

## Steps

1. **Collect comparables (target 10–20).** Search, newest first:
   - Same society: 99acres, MagicBricks, NoBroker, Housing.com, Square Yards rent pages
     for "<project> rent".
   - Same locality, same BHK: the locality rent pages on each platform
     (e.g. "2 BHK flats for rent in Hinjewadi Phase 3").
   - Prefer listings posted in the last 6 months; record `postedOn`.
   - For each: society, BHK, area and whether it is carpet/built-up, furnishing, rent,
     deposit, source, URL. Skip listings missing rent or BHK.
   - Mark anything read from a tool summary rather than the page as "(unverified)" in
     `source`.

2. **Normalise.** Convert to rent per carpet sq ft. If only built-up is given, carpet
   ≈ built-up × 0.75 (state this in `basis`). Drop outliers beyond 1.5× IQR.

3. **Build bands.** For each configuration in the project × furnishing
   (unfurnished, semi, fully): `low`, `high`, ₹/sq ft range, and one-line `basis`
   naming the comps used. Furnishing premiums in Indian metros as a sanity check:
   semi ≈ +5–10% over unfurnished, fully ≈ +15–25%.

4. **Adjust for the subject unit.**
   - Newer society / better amenities than comps: upper half of band.
   - Floor above 10 with a view, corner unit, 2 bathrooms in 2 BHK: +3–5% each.
   - No covered parking, low floor facing a road: −3–5%.

5. **Recommend.**
   - `askingRent`: round to nearest ₹500, usually top of the adjusted band.
   - `floorRent`: the lowest worth accepting (middle of band).
   - `deposit`: local norm (Pune/Bengaluru 2–6 months; Phase 3 Hinjewadi ~2 months).
   - `reasoning`: 3–5 bullet strings. `confidence`: high if 5+ same-society comps.

6. **Demand.** Tenant profile, seasonality, typical days to rent, drivers, risks.

7. **Listing tips.** 3–6 tips specific to this property and locality.

8. **Save and verify.** Write the JSON, `npm run validate`, commit as
   `research(<slug>): market research <date>`.

9. **Report to the owner** in a short table:

   | | Unfurnished | Semi | Fully |
   |---|---|---|---|
   | <BHK> | ₹low–high | ... | ... |

   then the recommended asking rent, floor rent and deposit, and 2–3 comps with links.
   Ask the owner to confirm `rental.expectedRent` and `rental.securityDeposit`;
   write their answer into property.json (never the recommendation by itself).
   If the owner later sets a different price (e.g. to rent faster), update only
   the fields the owner changed (`askingRent`, `floorRent` or `deposit`) and add a dated `reasoning` line saying
   it was the owner's call. Per-channel prices live in listings.json (`rental-listing`).

## Done when

- 10+ comparables with URLs (or a note saying why fewer exist).
- Bands for each relevant configuration × furnishing.
- Owner has confirmed rent and deposit in property.json.
