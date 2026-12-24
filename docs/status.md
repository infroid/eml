# Status

Updated 24 Dec 2026.

- Property 1, Kohinoor Sportsville T1-304 (`properties/kohinoor-sportsville-pune`): rented at ₹35,000 (PR #20). Deal done per Aman, 22 Dec. Portal listings should be taken down or marked closed; not verified here.
- Site: easymylease.in (Cloudflare Pages): static pages plus the web app Worker (PR #22).
- Product direction: web-first on Cloudflare, decided 22 Dec ([decisions](decisions.md)). Built in PR #22 (merge approved by Aman 24 Dec; **sign-in stays off until the Google client and secrets are added**): Worker (web + MCP), D1, owner/admin app, public pages, self-applying migrations, daily check. Cloudflare storage created 24 Dec (D1 `eml`, KV `eml-oauth`, `eml-media`, plus `-preview` twins); schema applied. 43 automated tests pass; run locally in workerd and driven end to end in a browser. Not yet tried against real Google sign-in, a real MCP client or live Cloudflare analytics. What is left for Aman: [deploy](deploy.md).
- Mismatch: `openspec/` and `docs/product-plan.md` still describe Flutter + Supabase.
- Hosting: easymylease.in answers from Cloudflare (checked 24 Dec: no GitHub headers), and the Cloudflare Pages project `easymylease` builds every PR. `portfolio.yml` still also publishes the static site to GitHub Pages (last run 21 Dec); harmless, can be retired once confirmed. `npm run build` builds the full app only on Cloudflare Pages (`CF_PAGES=1`). The PR preview serves the Worker and reports healthy (`/api/health`, `-preview` storage).

## Brand · 24 December 2026

The [EaseMyLease logo kit](../brand/README.md) is complete. The website and the web app both use it (header, footer, browser tab, phone icons, sign-in and listing pages); the artwork is read from `brand/` at build time by `scripts/brand.mjs`. The [name and rights checks](findings/brand-name.md) remain open.
