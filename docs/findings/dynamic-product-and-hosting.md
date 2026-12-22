# EaseMyLease as a dynamic product: hosting and product plan

Written 22 Dec 2026 (proposal, not decided). Limits checked on the vendors' pages on that date; "assumed" marks my estimates.

## Goal
Owners list a property in minutes and run the rent-out steps in one place. Tenants search and enquire. Hosting costs ₹0 until real traffic.

## Where the repo is today
- Static site built from `properties/*/property.json`, live on easymylease.in (Cloudflare Pages).
- Kohinoor Sportsville T1-304 is rented (PR #20). No `CLAUDE.md` or `docs/status.md` exists yet.
- `openspec/` plans two Flutter apps + Supabase, a "no web/admin site" rule, and no lease or tenant lifecycle. A web-first, rent-out-flow product conflicts with all three. Needs Aman's decision.

## Hosting options (free tiers, verified 22 Dec 2026)
| | Cloudflare (Workers + D1 + R2) | Supabase | Hybrid (CF front, Supabase data) |
|---|---|---|---|
| Compute | 100k Worker requests/day, static assets free and unlimited | 500k Edge Function calls/month | as left |
| Database | D1 (SQLite) 5 GB, 5M row reads/day, 100k row writes/day | Postgres 500 MB | Postgres 500 MB |
| Files | R2 10 GB, egress free | 1 GB, 5 GB egress | R2 10 GB |
| Auth | none built in (build or add library) | built in, 50k MAU | Supabase |
| Pauses when idle | no | yes, after 1 week | yes |
| Backups | Time Travel: restore to any minute in last 7 days on Free (30 on Paid); plus our own script exports | none on Free | none on Free |
| Next step up | Workers Paid $5/month | Pro $25/month | both |

Sources: [Cloudflare plans](https://www.cloudflare.com/plans.md), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/index.md), [R2 pricing](https://developers.cloudflare.com/r2/pricing), [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/), [D1 enforcement notice](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/), [Supabase pricing](https://supabase.com/pricing.md).

Catches:
- D1 on Free fails queries after the daily limit (enforced from 1 Sep 2026) until midnight UTC. Data is safe; the site's dynamic parts go down for the rest of the day.
- Supabase Free pauses after a week without activity and has no backups. Fine for development, risky for a live listing product.

## Recommendation: Cloudflare only, web first
- Pages/Workers static assets for the shell (already used).
- One Worker (Hono) as API and for server-rendering listing pages, cached at the edge for SEO.
- D1 for data, R2 for photos, Turnstile against bots, Cloudflare Access for the admin queue, Cron Trigger for 30-day "still available?" reminders.
- Trade-off: no Row Level Security or ready auth. Every permission check lives in Worker code, so it needs tests.

Capacity (assumed): an indexed search reads about 50 rows, so 5M reads/day ≈ 100k searches/day. The 100k Worker requests/day cap binds first. That fits thousands of daily visitors. Photos at ~3 MB per listing (about 20 web-size images) fit ~3,000 listings in 10 GB. Resize in the browser before upload; Cloudflare Images allows only 5,000 transformations/month free.

Upgrade trigger: sustained traffic near 70% of any daily cap. Then Workers Paid at $5/month.

Why not Supabase now: its free pausing and missing backups. Why not the hybrid: it keeps those problems and adds a second vendor.

Not checked: Firebase, Neon, Vercel. Vercel Hobby is non-commercial (assumed; verify before considering).

## Product: make listing and renting simple
Owner flow, 5 screens, phone first:
1. Sign in with Google (free). Phone/WhatsApp OTP comes later.
2. Basics: city, society (autocomplete), type, BHK, area, furnishing, rent, deposit.
3. Photos: pick many at once; tag by room; shrink in the browser.
4. Review: suggested rent from comparables and a generated description, both editable. Submit.
5. After approval: live page plus a "post to portals" kit (text + photos to copy). Portals have no free public posting API, so this stays manual.

Rent-out tracker per listing: Enquiry → Visit → Screening → Agreement → Registration → Police verification → Society NOC → Move-in. Each step has a short checklist and a template. Legal templates need a lawyer's check; EML is not a lawyer.

Tenant side keeps Aman's 5 Dec rule: search by city and type, call or portal link, no WhatsApp on tenant pages. This differs from `docs/product-plan.md`, which has verified-account WhatsApp contact, and from the current site build; see open decisions.

## Costs
- Hosting: ₹0 on Free plans. Domain already owned.
- Phone/WhatsApp OTP, if added: Meta list rate ₹0.115 per authentication message, plus provider markup and 18% GST (vendors show about ₹0.145) → roughly ₹0.14–0.17 per OTP. Needs Meta business verification. Source: [rates summary](https://instantdm.com/blog/whatsapp-business-api-pricing-2026-india-october-update) (third party; check Meta's page before committing).
- Payments (paid tiers) and any message sending need Aman's yes first.

## Phases
1. Dynamic MVP (≈2–3 weeks): D1 schema from `schema/property.schema.json`; import Kohinoor from JSON; API; Google sign-in; listing wizard; admin review queue; public pages from D1.
2. Rent-out flow: enquiry inbox, viewing slots, tracker, agreement and checklist templates.
3. Growth: rent suggestions from collected data, portal kit, WhatsApp OTP and alerts, paid tiers.

## Decided
- 22 Dec 2026, Aman: Cloudflare only, web-first. Replaces the Flutter + Supabase plan. See `docs/decisions.md`.

## Open decisions
- Marketplace for other owners from day one, or Aman's own properties first? (Assumed: Aman's network first, moderated.)
- Allow the rent-out tracker, which the old spec excluded? (Recommended: yes, phase 2.)
- Tenant contact: keep call/portal link (Aman's 5 Dec rule) or follow the spec's verified-account WhatsApp contact? Proposed: keep call/portal link.
- Identity: the spec requires phone verification, passkey enrolment and fresh passkey proof for listing submission. Phase 1 here defers all three (Google sign-in plus manual review). Approve the deferral?
- JSON in git vs D1 as source of truth. Proposed: D1 is live truth; nightly export to JSON in the repo as backup.
