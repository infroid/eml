# EaseMyLease

Aman's rental portfolio and the EaseMyLease product. Read `docs/status.md` first, then only the file you need.

- Rules: no merge, deploy, listing publish/edit or message to anyone without Aman's yes. Every figure has a source. No owner phone, exact unit number or documents on public pages without approval.
- Portfolio: `properties/<slug>/property.json` (+ media), schema in `schema/`, static site in `site/`, skills in `.claude/skills/`. `npm run build` builds the static site.
- App: `worker/src` (Hono Worker: REST, MCP, OAuth, D1, KV photos), `web/src` (Preact owner/admin SPA at `/app/`), `migrations/`. All permission checks are in `worker/src/permissions.ts`; REST and MCP both go through `worker/src/services/`. Approval is web-only.
- Look: `design/` (tokens, components, drawings, icons, page parts) serves the site, the listing pages and the app; read `design/README.md` before any UI change. Logo: `brand/`.
- Commands: `npm run typecheck`, `npm test` (workerd via vitest), `npm run build:pages` (site + SPA + Worker bundle), `npm run import:properties`.
- Decisions: `docs/decisions.md`. Deploy steps: `docs/deploy.md`. MCP: `docs/mcp.md`. Emails and WhatsApp, both off: `docs/messages.md`.
