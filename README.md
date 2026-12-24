# EaseMyLease

A nationwide residential and commercial property marketplace with optional, separately paid local coordination.

**Status: the `openspec/` Flutter + Supabase plan below is superseded (22 Dec 2026, see [docs/decisions.md](docs/decisions.md)). EaseMyLease is now a Cloudflare web app + MCP server: [docs/deploy.md](docs/deploy.md), [docs/mcp.md](docs/mcp.md).** The text below is the old specification: No runnable apps, deployed backend, migrations, production credentials or payment integration are present. The specification reflects owner decisions through **7 October 2026**.

## Product boundary

- Two **Flutter + Dart** iOS/Android apps: customer/lister and separate EML staff/admin, sharing reusable code
- One **Supabase application backend**: Auth, Postgres, private Storage and small Edge Functions; no independent backend or web/admin website
- Owners, authorized brokers and property-management businesses can list; one account can list and enquire, without shared broker-team workspaces
- Residential whole homes and rooms; clearly separate commercial discovery/forms; residential term defaults to an editable 11 calendar months, with explicit commercial terms
- Free/Pro/Max share core features with **1/5/25** non-archived listings. Pro/Max offer monthly/annual subscriptions with consented auto-renewal. Prices are configurable and amounts remain a prelaunch input
- Google/Apple sign-in before phone entry and WhatsApp setup OTP. Passkey enrollment and listing/sensitive-action verification remain, with biometrics or OS PIN/passcode. OTP: **three attempts per account AND per phone/day, all failures included**, reset midnight **Asia/Kolkata**. Returning users may sign in with Google/Apple or an enrolled passkey; sensitive actions still need fresh passkey proof
- Manual EML listing approval; material content edits reviewed while approved content stays public; price/availability updates immediate
- Verified-account WhatsApp contact and viewing-calendar handoff. Users send their own messages; EML does not confirm bookings or provide in-app chat
- PIN-scoped staff, central moderation fallback, and a separate per-PIN coordination switch
- Coordination has a manually accepted fixed monthly quote, advance payment, assigned staff and activation-based paid month; consented renewal, paid-end cancellation/nonpayment, and payment/staff-gated resumption

EML does not collect/hold tenant rent or deposits, execute tenant refunds, or pay owners. EML's own listing subscription and coordination fees are distinct. The unrelated MFC project remains protected.

## Property portfolio

This repo also holds the owner's rental property portfolio: one folder per property under [`properties/`](properties/README.md), JSON Schemas, a generated website, and four Claude skills (complete details, build website, rent research, list on platforms). See [docs/property-portfolio.md](docs/property-portfolio.md). First property: [Kohinoor Sportsville, Pune](properties/kohinoor-sportsville-pune/property.json).

## Start here

- [OpenSpec workflow and capability map](openspec/README.md)
- [Confirmed decisions and historical question dispositions](openspec/changes/establish-easemylease-foundation/business-questions.md)
- [Consolidated remaining points](openspec/changes/establish-easemylease-foundation/remaining-points.md)
- [Detailed implementation design](openspec/changes/establish-easemylease-foundation/design.md)
- [Requirement scenarios](openspec/changes/establish-easemylease-foundation/specs/)
- [Validation report](docs/openspec-validation.md)

## Supporting plans

- [Product journeys](docs/product-plan.md)
- [Architecture and data overview](docs/architecture-and-data.md)
- [Implementation roadmap](docs/implementation-roadmap.md)

The active requirements intentionally exclude the earlier unapproved full tenancy/ledger/repair expansion. Rejected choices and later corrections are preserved in [reconciliation history](openspec/changes/establish-easemylease-foundation/reconciliation.md). Settled product decisions are separate from remaining provider/pricing/legal configuration and engineering verification. Documentation publication does not authorize actual provisioning, document collection, recurring mandates, charges, or app-store release.
