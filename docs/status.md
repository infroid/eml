# Status

Updated 22 Dec 2026.

- Property 1, Kohinoor Sportsville T1-304 (`properties/kohinoor-sportsville-pune`): rented at ₹35,000 (PR #20). Deal done per Aman, 22 Dec. Portal listings should be taken down or marked closed; not verified here.
- Site: static, on easymylease.in (Cloudflare Pages).
- Product direction: web-first on Cloudflare, decided 22 Dec ([decisions](decisions.md)). Built 23 Dec in a PR, **not merged, not deployed**: Worker (web + MCP), D1 schema, owner/admin app, public pages, daily usage check. 22 automated tests pass; run locally with wrangler only. Steps to go live: [deploy](deploy.md). Untested against real Google, Cloudflare Analytics or a real MCP client.
- Mismatch: `openspec/` and `docs/product-plan.md` still describe Flutter + Supabase.
- Missing: `CLAUDE.md`, which the project instructions expect.
- Mismatch: `.github/workflows/portfolio.yml` deploys the static site to GitHub Pages, while earlier notes say Cloudflare Pages. Check which one easymylease.in uses before switching the Pages build command to `npm run build:pages`.
