# Status

Updated 25 Dec 2026.

- Property 1, Kohinoor Sportsville T1-304 (`properties/kohinoor-sportsville-pune`): rented at ₹35,000 (PR #20). Deal done per Aman, 22 Dec. Portal listings should be taken down or marked closed; not verified here.
- Site: easymylease.in (Cloudflare Pages): static pages plus the web app Worker (PR #22).
- Product direction: web-first on Cloudflare, decided 22 Dec ([decisions](decisions.md)). Live since 24 Dec (PR #22), Google sign-in tested by a real sign-in the same day: Worker (web + MCP), D1, owner/admin app, public pages, self-applying migrations, daily check. Cloudflare storage created 24 Dec (D1 `eml`, KV `eml-oauth`, `eml-media`, plus `-preview` twins); schema applied. 45 automated tests pass. On 24 Dec a test listing went from draft to approval to its public page on the live site, showed nothing private, and was removed. The official MCP client library passed sign-in, approval, token refresh and drafting against a local copy (24 Dec). Not yet tried: Claude itself on the live site and live Cloudflare analytics; the daily check is off until `TICK_SECRET` is set. What is left: [deploy](deploy.md).
- Pune flat in the app: imported 24 Dec from `property.json` into Aman's account (`import-kohinoor-sportsville-pune`), marked rented, so it is not public there. Edits in the app do not flow back to `property.json`; the static page still reads the repo.
- Mismatch: `openspec/` and `docs/product-plan.md` still describe Flutter + Supabase.
- Hosting: easymylease.in answers from Cloudflare (checked 24 Dec: no GitHub headers), and the Cloudflare Pages project `easymylease` builds every PR. `portfolio.yml` still also publishes the static site to GitHub Pages (last run 21 Dec); harmless, can be retired once confirmed. `npm run build` builds the full app only on Cloudflare Pages (`CF_PAGES=1`). The PR preview serves the Worker and reports healthy (`/api/health`, `-preview` storage).

## Look and brand · 25 December 2026

The Line-drawn look ([design](../design/README.md)) and the new logo ([brand](../brand/README.md)) are built into every page of the site, the listing pages and the app, waiting for Aman's yes to go live. This replaces PR #30 ("Soft and airy"), which Aman turned down; it can be closed once this one is merged. The [name and rights checks](findings/brand-name.md) remain open, now for the new mark too.

- The GitHub Pages mirror has no Worker, so its search and "Homes" links do not work there. One more reason to retire it.
- Homes live in two places: static pages read `properties/`, `/browse` reads the app. A home has to be in the app to show up in search.
