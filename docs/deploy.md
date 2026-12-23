# Deploying the web app and MCP server

Nothing here has been run against a real Cloudflare account. Every step below is yours to do, in this order.

**Do not merge the PR before steps 1 to 6.** Pages reads `wrangler.jsonc` on every deploy, and it still holds placeholder ids until step 1.

## What gets deployed
One Cloudflare Pages project (`eml`, already Git-connected) in advanced mode:
- `dist/` = the existing static site, plus the owner/admin app under `/app/`.
- `dist/_worker.js` = the Worker (Hono): `/api`, `/auth`, `/media`, `/mcp`, `/authorize`, `/oauth/*`, `/browse`, `/l/*`.
- `dist/_routes.json` makes only those paths invoke the Worker. Static pages and assets never count against the 100k requests/day.

## Steps
1. **Create the bindings** (Cloudflare dashboard, or `npx wrangler d1 create eml` and `npx wrangler kv namespace create OAUTH_KV` / `MEDIA`). Paste the three ids into `wrangler.jsonc`. Use the same account as foundation (decided 22 Dec: shared free limits).
2. **Create the schema**: `npx wrangler d1 migrations apply eml --remote`. Migrations are applied by hand, like foundation.
3. **Google sign-in**: in Google Cloud Console create an OAuth client (type Web). Authorised redirect URI: `https://easymylease.in/auth/google/callback`. Scopes: `openid email profile`.
4. **Secrets** (Pages > Settings > Variables and Secrets, production): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET` (32+ random chars), `TICK_SECRET` (random). Optional for the usage check: `CF_API_TOKEN` (Account Analytics: Read only) and `CF_ACCOUNT_ID`.
5. **Vars** in `wrangler.jsonc`: `BASE_URL` (no trailing slash), `ADMIN_EMAILS` (you), `ALLOWED_EMAILS` (people in your network who may list; empty means only admins until you tick "May list" in the Review page).
6. **Pages build settings**: build command `npm run build:pages`, output directory `dist`. (Today it is `npm run build`.)
7. **Import Kohinoor** (optional): `npm run import:properties`, then
   `npx wrangler d1 execute eml --remote --file seed/import.sql` and
   `npx wrangler kv bulk put seed/media-kv.json --namespace-id <MEDIA id> --remote`.
   It imports as **rented** (not public). Re-running leaves existing listings and photos alone; add `--replace` only if you want the repo version to overwrite app edits. `seed/` is git-ignored: it contains the private notes.
8. **Daily check**: GitHub repo secret `TICK_SECRET` (same value) and variable `APP_URL`. The workflow `tick.yml` then runs daily and fails, so GitHub e-mails you, when any shared free-tier limit reaches 70%.
9. **Cut over**: merge to `master`; Pages builds and deploys.

## First sign-in checks
- `/api/me` shows `signedIn:false`; sign in at `/app/`; your e-mail should show role `admin`.
- Add a property, add 3+ photos, submit; Review > Approve; it appears on `/browse` and `/l/<slug>`.
- Connect an AI assistant: see [mcp.md](mcp.md).

## Limits to watch (shared with foundation until the accounts are split)
| Limit (Workers Free, per day) | Number | Where it bites here |
|---|---|---|
| Worker requests | 100,000 | dynamic paths only (see `_routes.json`); public pages edge-cached 10 min |
| D1 rows read / written | 5M / 100k | search reads about 20 rows; each save writes a few |
| KV reads / writes | 100k / 1,000 | photo uploads (1 write each) and first view of each photo (reads are cached for a year) |
| KV storage | 1 GB per account | about 300 listings at 3 MB (assumed); foundation's media already uses some |
Numbers from `docs/findings/dynamic-product-and-hosting.md` (checked 22 Dec 2026). When the daily check goes red: add the Cloudflare card (Workers Paid $5/month) or split the account.

## Rollback
Redeploy the previous Pages build. The database is additive: nothing in the static site reads it.
