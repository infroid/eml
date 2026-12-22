# Decisions

One line per decision, newest first. Detail lives in `docs/findings/`.

- 2026-12-22 (Aman): Photos in Workers KV now (no card), move to R2 once a card is added. KV Free limits checked: 1 GB, 1,000 writes/day, 100k reads/day. See findings, "Photo storage".
- 2026-12-22 (Aman): EML shares the free Cloudflare account limits with foundation for now. Separate Cloudflare accounts later; pay for hosting only once demand shows. No Workers Paid or billing profile yet, so media stays in KV and R2 waits.
- 2026-12-22 (Aman): Follow the foundation.infroid.in pattern: a web app plus an MCP server (OAuth) on one Cloudflare Pages Worker, so AI assistants can act with the user's own permissions. Details in the findings doc.
- 2026-12-22 (Aman): Build EaseMyLease web-first on Cloudflare only (Workers, D1, R2). This replaces the Flutter apps + Supabase plan and the "no web site" rule in `openspec/`. Reasoning and limits: [dynamic-product-and-hosting](findings/dynamic-product-and-hosting.md). Still open there: other owners from day one, tenant contact method, identity deferral, rent-out tracker, JSON vs D1 as source of truth. `openspec/` and `docs/product-plan.md` are not yet updated and are superseded where they conflict.
