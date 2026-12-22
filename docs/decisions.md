# Decisions

One line per decision, newest first. Detail lives in `docs/findings/`.

- 2026-12-22 (Aman): Build EaseMyLease web-first on Cloudflare only (Workers, D1, R2). This replaces the Flutter apps + Supabase plan and the "no web site" rule in `openspec/`. Reasoning and limits: [dynamic-product-and-hosting](findings/dynamic-product-and-hosting.md). Still open there: other owners from day one, tenant contact method, identity deferral, rent-out tracker, JSON vs D1 as source of truth. `openspec/` and `docs/product-plan.md` are not yet updated and are superseded where they conflict.
