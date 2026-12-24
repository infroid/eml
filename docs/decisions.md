# Decisions

One line per decision, newest first. Detail lives in `docs/findings/`.

- 2026-12-25 (Aman): New look and new logo everywhere. Aman picked "Soft and airy" from twelve prototypes, asked for a full design system built on it, and picked the "corner with light" logo. One stylesheet, one icon set and one set of page parts in [design](../design/README.md) now serve the static site, the listing pages and the owner app. What changed with it: search on every page goes to `/browse`; the home page reads open homes from `/api/public/listings`; saved homes stay in the visitor's browser; evening colours follow the device; the last WhatsApp enquiry buttons left the tenant pages (rule of 5 Dec). Per-property accent colours are no longer used.
- 2026-12-24 (Aman): Use the new logo kit everywhere. The app takes its logo and icons from `brand/` at build time (`scripts/brand.mjs`), so the artwork has one home.
- 2026-12-24 (Aman asked Claude to take charge): Finished the app so it runs itself. The Worker applies its own schema migrations; PR previews use separate `-preview` storage (same pattern as raunak-club); live listings nobody confirmed for 37 days are paused by the daily tick (the owner re-opens with one tap); photo uploads are capped to protect the shared 1,000 KV writes a day; `/api/health` shows what is configured. Enquiry forms and e-mail notices stay out until Aman decides, because they message people. Steps left for Aman: [deploy](deploy.md).
- 2026-12-23 (Aman, via build thread): Built the web app + MCP server (PR on `claude/project-thread-ts6fjy`). Assumed answers to the open questions: tenants contact owners by phone or portal links (no WhatsApp); Google sign-in, phone/passkey identity deferred, Aman reviews each listing by hand; only Aman's network may list at first (`can_list` flag, `ALLOWED_EMAILS`); the rent-out tracker waits for phase 2. D1 is the live store for the app; `properties/*/property.json` stays the source for the static site and the skills, imported one way by `scripts/import-properties.mjs`. No nightly D1-to-JSON export yet. Edits to an approved listing, other than rent, deposit and availability, send it back to review (offline until approved again): simpler than keeping two versions; revisit if owners complain. Details: [deploy](deploy.md), [mcp](mcp.md).
- 2026-12-22 (Aman): Photos in Workers KV now (no card), move to R2 once a card is added. KV Free limits checked: 1 GB, 1,000 writes/day, 100k reads/day. See findings, "Photo storage".
- 2026-12-22 (Aman): EML shares the free Cloudflare account limits with foundation for now. Separate Cloudflare accounts later; pay for hosting only once demand shows. No Workers Paid or billing profile yet, so media stays in KV and R2 waits.
- 2026-12-22 (Aman): Follow the foundation.infroid.in pattern: a web app plus an MCP server (OAuth) on one Cloudflare Pages Worker, so AI assistants can act with the user's own permissions. Details in the findings doc.
- 2026-12-22 (Aman): Build EaseMyLease web-first on Cloudflare only (Workers, D1, R2). This replaces the Flutter apps + Supabase plan and the "no web site" rule in `openspec/`. Reasoning and limits: [dynamic-product-and-hosting](findings/dynamic-product-and-hosting.md). Still open there: other owners from day one, tenant contact method, identity deferral, rent-out tracker, JSON vs D1 as source of truth. `openspec/` and `docs/product-plan.md` are not yet updated and are superseded where they conflict.

## The open corner

25 December 2026 · EaseMyLease identity

Aman chose this mark from three drawn for the new look: the corner of a room, which is also the L of Lease, with light coming in. The letters are Wix Madefor Display, turned into outlines. Artwork and rules: [brand](../brand/README.md). No trademark search has been done ([name and rights checks](findings/brand-name.md)).

It replaces the threshold of 24 December, kept with its reasoning in [the archive](archive/logo-threshold/README.md).
