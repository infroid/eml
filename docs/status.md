# Status

Updated 24 Dec 2026.

- Property 1, Kohinoor Sportsville T1-304 (`properties/kohinoor-sportsville-pune`): rented at ₹35,000 (PR #20). Deal done per Aman, 22 Dec. Portal listings should be taken down or marked closed; not verified here.
- Site: static, on easymylease.in (Cloudflare Pages).
- Product direction: web-first on Cloudflare, decided 22 Dec ([decisions](decisions.md)). Built in PR #22 (open, **not merged, not deployed**): Worker (web + MCP), D1, owner/admin app, public pages, self-applying migrations, daily check. Cloudflare storage created 24 Dec (D1 `eml`, KV `eml-oauth`, `eml-media`, plus `-preview` twins); schema applied. 39 automated tests pass; run locally in workerd and driven end to end in a browser. Not yet tried against real Google sign-in, a real MCP client or live Cloudflare analytics. What is left for Aman: [deploy](deploy.md).
- Mismatch: `openspec/` and `docs/product-plan.md` still describe Flutter + Supabase.
- Open question: where easymylease.in points today. `portfolio.yml` publishes the static site to GitHub Pages (last run 21 Dec), yet a Cloudflare Pages project `easymylease` also builds every PR. `npm run build` now builds the full app only on Cloudflare Pages (`CF_PAGES=1`), so both can coexist. The app needs the domain on the Cloudflare project ([deploy](deploy.md), step 4).
