# EaseMyLease

A mobile app to list, find, rent, and optionally professionally manage rental homes, with owners, tenants, and the operations team using the same app.

**Status: planning only.** This repository contains the product and engineering plan. It does not yet contain a runnable app, deployed backend, database migrations, payment integration, or production configuration.

## Product boundary

- One cross-platform iOS and Android app, chosen stack: **Flutter + Dart**
- One **Supabase backend** for Auth, Postgres, private Storage, and small Edge Functions
- Tenant, owner, property manager, and administrator experiences inside that same mobile app
- No web app, no admin website, and no separate custom backend service
- The user owns **easemylease.in**. Owning the domain does not add a website to this scope

Anyone can submit a rental listing, subject to verification and the account's allowance: **Free: 1 listing; Pro: 5 listings; Max: 25 listings**. Prices and billing terms have not been specified. **WhatsApp OTP confirmation is capped at 3 requests per user per day**, enforced on the backend.

The planning assumption is long-term residential rentals, with a separate opt-in professionally managed service. Goa is a possible market, not a confirmed launch location. Holiday stays are a different operating model and are not silently included.

## What the app will cover

1. Owner listings, plan limits, and optional managed-property onboarding
2. Home discovery, viewing requests, and rental applications
3. Lease records, occupants, documents, and move-in inspections
4. Rent dues, deposit records, and verified manual receipts
5. Maintenance requests, approvals, and service history
6. Renewals, notices, move-out inspections, and settlement records
7. Owner summaries, staff work queues, notifications, and an audit trail

This is the complete intended rental-management concept, implemented in small, testable stages. Initial financial features record obligations and payments completed elsewhere; they do not collect, transfer, hold, or refund money.

## Read the plan

- [Product, roles, screens, and workflows](docs/product-plan.md)
- [Architecture, data model, and security](docs/architecture-and-data.md)
- [Implementation order, acceptance gates, and open decisions](docs/implementation-roadmap.md)

## Decisions before implementation

- Confirm which listing states consume the 1/5/25 allowance, downgrade behavior, plan pricing, and subscription billing approach
- Confirm whether WhatsApp OTP is account sign-in, listing confirmation, or both; the plan provisionally uses phone sign-in/verification. Confirm the daily reset timezone and failed-delivery policy
- Are rentals exclusively long-term, and are whole homes sufficient at launch?
- Confirm operating entity, launch geography, management-versus-sublease model, contract terms, identity-document policy, and financial reconciliation rules
- Confirm a dedicated Supabase project, organization, region, and current cost before provisioning; do not reuse or alter an unrelated project's database

No platform provisioning, credential creation, domain changes, paid subscriptions, or app-store publishing is authorized by this plan alone.

## Development approach

Keep one repository and one Flutter app package, using `supabase_flutter` for backend access. Small Supabase Edge Functions remain server-side Deno/TypeScript; this does not add a second application or separate backend service. Add `lib/`, native iOS/Android projects and the `supabase/` directory only when implementation starts. Begin with local development and synthetic test data; progress through the acceptance gates before inviting real owners or tenants. Pin the tested Flutter SDK and dependency versions and commit `pubspec.lock` when scaffolding. See the roadmap for the proposed layout and quality checks.

Plan researched on **1 October 2026**. Recommendations are design choices, not claims that the product already exists. Technical references and current Supabase changes are linked in the architecture document.
