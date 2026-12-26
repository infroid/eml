# Deploy

Status 26 Dec 2026: live on easymylease.in, Google sign-in included. Claude is connected (step 5), the daily check runs, and rent agreements are on (`DATA_KEY`, step 2).
Without the secrets the site still works and sign-in shows "not switched on yet".

## What is already done (Cloudflare account shared with infroid-foundation)

| Purpose | Production | PR previews |
|---|---|---|
| D1 database | `eml` (`ca18c827-3829-4549-b8bf-e0088f8b71be`) | `eml-preview` (`e4642702-824f-4884-9f38-4fc24293b553`) |
| KV, OAuth state | `eml-oauth` (`853f997fc57c4d5da3e94c3c67a9c918`) | `eml-oauth-preview` (`52dcb7ff873742eb88ad3360336d3d75`) |
| KV, photos | `eml-media` (`531dfe11d3df4d5c9b1d20c53ff6698e`) | `eml-media-preview` (`d774f912377446d6ac6eb9a40660f227`) |

- IDs are in `wrangler.jsonc` (not secrets). Same `-preview` pattern as `raunak-club`.
- Schema (`migrations/0001_init.sql`) applied to both databases on 24 Dec. Later migrations apply **by themselves**: the Worker runs any new file in `migrations/` once, atomically, on its first request after a deploy (`worker/src/services/migrate.ts`). No wrangler login or API token needed. Same `d1_migrations` table as wrangler, so both agree.
- `migrations/0002_three_roles.sql` (step 1 of the AI-native plan) runs this way on the first request after its deploy. Rehearsed on a database made and filled by the build before it: every person, home and photo was still there. It also changes how to go back, see "Rollback".
- `migrations/0003_agreements.sql` (rent agreements) runs the same way. It only adds tables, so the build before it keeps working on the new database.
- `migrations/0004_map.sql` (the map) runs the same way. It only adds three columns and a small table, so the build before it keeps working.
- `migrations/0005_move_in.sql` (move-in steps) runs the same way. It only adds two tables and one column, so the build before it keeps working.
- `migrations/0008_messages.sql` (emails and WhatsApp) runs the same way. It only adds two columns and a table, so the build before it keeps working.
- `migrations/0011_exit.sql` (moving out) runs the same way. It only adds three tables and three columns, so the build before it keeps working. If the site goes back to that build, stays that ended show as running again, and nothing is lost.
- PR previews use the `-preview` storage and have no secrets: public pages work, sign-in does not. A PR can never touch live data.
- `npm run build` builds everything when Cloudflare Pages runs it (`CF_PAGES=1`): static site, owner app (`/app/`), Worker. GitHub Pages (`portfolio.yml`) still gets the static site only. If the Pages project uses another build command, set it to `npm run build`, output `dist`.

## Only Aman can do these

1. **Google sign-in client** (5 min). [Google Cloud credentials](https://console.cloud.google.com/apis/credentials) > Create credentials > OAuth client ID > Web application.
   - Authorized redirect URI, exactly: `https://easymylease.in/auth/google/callback`
   - Done 24 Dec: Google Cloud project `easemylease`, app published ("In production"), policy link `https://easymylease.in/privacy/` saved.
   - Keep the Client ID and Client secret for step 2.
2. **Secrets in Cloudflare Pages.** Dashboard > Workers & Pages > easymylease > Settings > Variables and Secrets > Production > Add (type Secret). A new secret works only after a redeploy (Deployments > Retry deployment). On 26 Dec everything except the optional pair is set:
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` from step 1
   - `SESSION_SECRET`: output of `openssl rand -hex 32`
   - `DATA_KEY`: output of `openssl rand -hex 32`. Switches rent agreements on, and locks the ID details, terms and papers in them. **Keep a copy in a password manager.** If it is lost or changed, everything locked with it is unreadable for good; there is no way back.
   - `TICK_SECRET`: output of `openssl rand -hex 24` (step 3 needs the same value). Nobody kept a copy of the one in use: to change it, make a new one, save it in both places and redeploy
   - Emails and WhatsApp stay off until their own secrets are set, only with Aman's yes: [messages](messages.md).
   - Optional, for the usage alert: `CF_ACCOUNT_ID` and `CF_API_TOKEN` (create a token with only Account Analytics: Read).
3. **GitHub, for the daily check.** [Repo settings > Secrets and variables > Actions](https://github.com/infroid/eml/settings/secrets/actions): secret `TICK_SECRET` (same value as step 2), variable `APP_URL` = `https://easymylease.in`.
4. **Check:** `https://easymylease.in/api/health` says `ready: true` when sign-in is set up.
5. **Connect Claude:** [Connectors page](https://claude.ai/customize/connectors) > + Add > Add custom connector > `https://easymylease.in/mcp`. Sign-in is OAuth; if Claude asks when to sign in, pick "Sign in when needed" ([Claude docs](https://claude.com/docs/connectors/custom/remote-mcp)), so search works before it. See `docs/mcp.md` and [/ai/](https://easymylease.in/ai/). A connector added before the tools got their new names may need to be opened once, or removed and added again, to show them.

## Switching the map on

**Not planned:** Aman decided against a map on 26 Dec 2026, for cost reasons, so there is nothing to do here. Everything about the map stays hidden until `MAPS_KEY` is set. About 15 minutes, all in the Google project `easemylease` that sign-in already uses.

1. **Billing check.** Open [Google Cloud Billing](https://console.cloud.google.com/billing) > your account > Payment settings. Country must say **India**. If it says something else, make a new billing account with India as its country. Google asks for a card. Then link it to the project `easemylease`.
2. **Switch on two services:** [Maps JavaScript API](https://console.cloud.google.com/apis/library/maps-backend.googleapis.com) and [Maps Embed API](https://console.cloud.google.com/apis/library/maps-embed-backend.googleapis.com) > Enable. If Google offers to switch on all map services, decline.
3. **Key.** [Credentials](https://console.cloud.google.com/apis/credentials) > Create credentials > API key. Application restrictions: Websites, `https://easymylease.in/*`. API restrictions: only the two services above. The key is visible in the page by design, so these two limits are what protects it.
4. **Google's own limit.** [Google Maps Platform > Quotas](https://console.cloud.google.com/google/maps-apis/quotas) > Maps JavaScript API > tick map loads per day > Edit > 320. If the page offers only a limit per minute, set that to 30 and rely on ours. Also [Budgets & alerts](https://console.cloud.google.com/billing/budgets) > a ₹100 budget; it only sends an e-mail, it stops nothing.
5. **Cloudflare.** Workers & Pages > easymylease > Settings > Variables and Secrets > Production > add the secret `MAPS_KEY`, then Deployments > Retry deployment.
6. **Check.** `https://easymylease.in/api/health` says `map: true`; [Homes](https://easymylease.in/browse) shows List and Map; a home with a pin shows a map on its page.

- **Our own limit** is 320 openings a day, then people see the list and one line that says why. 320 × 31 = 9,920, under the 10,000 a month Google gives everybody. The count restarts at midnight in California, as Google's does.
- **2,200 a day** (68,200 a month, under India's 70,000) only after the first bill or Google support confirms India prices: they need an account billed in India *and* most use in India, and Google's page has no way to check beforehand ([prices](https://developers.google.com/maps/billing-and-pricing/pricing-india), [who gets them](https://developers.google.com/maps/billing-and-pricing/india), read 26 Dec 2026). Set the variable `MAPS_DAILY_LIMIT` to `2200`, and the limit in 4 as well.
- The map on a home's own page uses the Embed service, which is free without a limit ([Google](https://developers.google.com/maps/documentation/embed/usage-and-billing), read 26 Dec 2026).
- **Switching it off:** delete `MAPS_KEY` and redeploy. Pins stay in the database.

## Who can do what

Everybody who signs in is a member and may list homes; an admin reads each one before it goes live. Admins are named and removed under Waiting > People. So are partner brokers, with their services and fees. They see an agreement only while they register it or do its police verification; an admin sees none ([rent agreements](findings/rent-agreements.md)). `ADMIN_EMAILS` in `wrangler.jsonc` is the way back in: whoever it names is an admin again, and unblocked, at their next sign-in.

## Rollback and backups

- Bad deploy: Pages > Deployments > pick the last good one > Rollback. This does not touch the database.
- **Going back to a build from before `0002_three_roles.sql`:** that build cannot sign anybody in on the new database (public pages keep working). So also restore the database to the minute before it changed, `2026-12-26T07:20:00Z` in production, with Time Travel below. Changes made since then are lost.
- Data: D1 Time Travel keeps 7 days of point-in-time restore on the Free plan (30 on Paid) (`wrangler d1 time-travel restore eml --timestamp=...`).

## Limits that protect the shared free plan

Static pages and assets bypass the Worker (`dist/_routes.json`). Public lists are edge-cached 10 min and listing pages 1 min (so a withdrawn phone number disappears within a minute). Searches by AI apps without an account (`/mcp`) go straight to the database, like a search on `/browse` that is not cached yet; nothing in the app limits how many. If the daily check shows them eating the limits, add the one [rate limiting rule](https://developers.cloudflare.com/waf/rate-limiting-rules/) a Free zone has, for `/mcp`: it counts per IP address over 10 seconds, and one AI company's users can share an address, so set it high. Photo and paper uploads: 100 per owner and 600 in total per day (KV allows 1,000 writes a day, shared with foundation). The daily check (GitHub Action) fails, so GitHub e-mails Aman, when any shared limit reaches 70%. It also lists live homes nobody has confirmed for 30 days, as the admin page does. It pauses none until owners can be reminded by e-mail.
