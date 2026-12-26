# Status

Updated 26 Dec 2026.

- Property 1, Kohinoor Sportsville T1-304 (`properties/kohinoor-sportsville-pune`): rented at ₹35,000 (PR #20). Deal done per Aman, 22 Dec. Portal listings should be taken down or marked closed; not verified here.
- Site: easymylease.in (Cloudflare Pages): static pages plus the web app Worker (PR #22).
- Product direction: web-first on Cloudflare, decided 22 Dec ([decisions](decisions.md)). Live since 24 Dec (PR #22), Google sign-in tested by a real sign-in the same day: Worker (web + MCP), D1, owner/admin app, public pages, self-applying migrations, daily check. Cloudflare storage created 24 Dec (D1 `eml`, KV `eml-oauth`, `eml-media`, plus `-preview` twins); schema applied. 45 automated tests pass. On 24 Dec a test listing went from draft to approval to its public page on the live site, showed nothing private, and was removed. The official MCP client library passed sign-in, approval, token refresh and drafting against a local copy (24 Dec). Aman connected Claude to the live site the same night, and it read the Pune flat. Not yet tried: an editing tool from Claude on the live site, and live Cloudflare analytics; the daily check is off until `TICK_SECRET` is set. What is left: [deploy](deploy.md).
- Three roles and a clean base (step 1 of the AI-native plan): live since 26 Dec (PR #34, Aman's yes). The live database moved over by itself at 07:21 UTC and kept every row (1 person, 1 home, 17 photos). Everybody who signs in may list. A change to an approved home waits beside the live version (`listings.edit`, `photos.pending`; code in `worker/src/services/edits.ts`). Admins find any home or person, take a home down with a reason, block people, name admins and read who did what, on the web only (`worker/src/services/admin.ts`, `users.ts`). The daily check reports and pauses nothing; it does not run yet, because it needs `TICK_SECRET` and `APP_URL` ([deploy](deploy.md)).
- Rent agreements, from "visit or rent this home" to the registered papers: in the live build since 26 Dec (PR #35, Aman's yes; [flow and rules](findings/rent-agreements.md)). Switched off until `DATA_KEY` is set ([deploy](deploy.md)). Open: the names of the partner brokers, and a lawyer's look at the wording. Once it is on: add the Pune flat's agreement and its papers in the app, never in this repo.
- Pune flat in the app: imported 24 Dec from `property.json` into Aman's account (`import-kohinoor-sportsville-pune`), marked rented, so it is not public there. Edits in the app do not flow back to `property.json`; the static page still reads the repo.
- Mismatch: `openspec/` and `docs/product-plan.md` still describe Flutter + Supabase.
- Hosting: easymylease.in answers from Cloudflare (checked 24 Dec: no GitHub headers), and the Cloudflare Pages project `easymylease` builds every PR. `portfolio.yml` still also publishes the static site to GitHub Pages (last run 21 Dec); harmless, can be retired once confirmed. `npm run build` builds the full app only on Cloudflare Pages (`CF_PAGES=1`). The PR preview serves the Worker and reports healthy (`/api/health`, `-preview` storage).

## Look and brand · 25 December 2026

The Line-drawn look ([design](../design/README.md)) and the new logo ([brand](../brand/README.md)) are built into every page of the site, the listing pages and the app, live with PR #31 (Aman's yes, 25 Dec). It replaced PR #30 ("Soft and airy"), which Aman turned down. The [name and rights checks](findings/brand-name.md) remain open, now for the new mark too.

- The GitHub Pages mirror has no Worker, so its search, "Homes" and owner links go to easymylease.in.
- Homes live in two places: static pages read `properties/`, `/browse` reads the app. A home has to be in the app to show up in search.

## Next product plan · 25 December 2026

Aman asked for fewer roles, brokers only on request, use through people's own AI, and a map. The final version is in [ai-native-plan](ai-native-plan.md), with the [audit and rivals](findings/ai-native-audit-and-rivals.md) behind it. Step 1 (three roles, clean base) is live since 26 Dec, PR #34. Of steps 2 to 5 nothing is live yet as of 26 Dec, and each goes live only with its own yes: the map (2) is built and waits for its merge and a Google key ([steps](deploy.md#switching-the-map-on)), the AI front door (3) is built and waits in PR #38, e-mails to owners (4) and the broker trial (5) are not built. Asking for a home in the app, a part of step 4, came with the rent agreements above and is switched off with them.
