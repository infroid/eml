# EaseMyLease

A mobile app to list, find, rent, and optionally coordinate residential and commercial properties, with owners, tenants, and the operations team using the same app.

**Status: planning only.** This repository contains the product and engineering plan. It does not yet contain a runnable app, deployed backend, database migrations, payment integration, or production configuration.

## Product boundary

- One cross-platform iOS and Android app, chosen stack: **Flutter + Dart**
- One **Supabase backend** for Auth, Postgres, private Storage, and small Edge Functions
- Tenant, owner, property manager, and administrator experiences inside that same mobile app
- No web app, no admin website, and no separate custom backend service
- The user owns **easemylease.in**. Owning the domain does not add a website to this scope

Anyone can submit a rental listing, subject to verification and the account's allowance: **Free: 1 listing; Pro: 5 listings; Max: 25 listings**. Prices and billing terms have not been specified. **WhatsApp OTP is required for both sign-in and listing confirmation, capped at 3 per user per day**, enforced on the backend. Whether that budget is shared across purposes, what counts, and when it resets remain open decisions.

Residential and commercial properties have clearly separate listing forms and discovery. Residential listings default to an editable **11-calendar-month** term. Listers may specify terms; commercial listings require an explicit term pending an approved jurisdiction-specific template. No universal commercial term or legal exemption is assumed. Optional management is **coordination only**. Launch geography, commercial subtypes/representatives, and inventory granularity remain open; holiday/nightly stays are outside this lease-focused change.

## What the app will cover

1. Owner listings, plan limits, and optional managed-property onboarding
2. Home discovery, viewing requests, and rental applications
3. Lease records, occupants, documents, and move-in inspections
4. Rent dues, deposit records, and verified manual receipts
5. Maintenance requests, approvals, and service history
6. Renewals, notices, move-out inspections, and settlement records
7. Owner summaries, staff work queues, notifications, and an audit trail

This is the proposed rental-coordination concept, to be implemented in small, testable stages. Informational financial features record obligations and verified payments completed elsewhere; EaseMyLease does not collect, transfer, hold, refund, or pay out rent/deposits. No application features are implemented yet.

## Read the specification

- [OpenSpec entry point and workflow](openspec/README.md)
- [Proposed foundation change](openspec/changes/establish-easemylease-foundation/proposal.md)
- [Business answers and remaining questions](openspec/changes/establish-easemylease-foundation/business-questions.md)
- [Detailed capability requirements](openspec/changes/establish-easemylease-foundation/specs/)
- [Validation evidence](docs/openspec-validation.md)

The OpenSpec change is proposed and unimplemented. Unanswered business choices explicitly block their affected implementation tasks. The older narrative plans below remain supporting context and have been reconciled with the latest confirmed answers.

## Read the plan

- [Product, roles, screens, and workflows](docs/product-plan.md)
- [Architecture, data model, and security](docs/architecture-and-data.md)
- [Implementation order, acceptance gates, and open decisions](docs/implementation-roadmap.md)

## Decisions before implementation

- Confirm which listing states consume the 1/5/25 allowance, downgrade behavior, plan pricing, and subscription billing approach
- Confirm shared-versus-separate OTP budget, daily reset timezone, failed-delivery counting, recovery, and listing-proof timing. Both sign-in and separate listing confirmation are confirmed purposes
- Define residential/commercial subtypes, rentable-unit granularity, and commercial legal-entity/representative rules; preserve the editable 11-month residential default
- Confirm operating entity, launch geography, coordination scope, contract terms, identity-document policy, and financial reconciliation rules
- Confirm a dedicated Supabase project, organization, region, and current cost before provisioning; do not reuse or alter an unrelated project's database

No platform provisioning, credential creation, domain changes, paid subscriptions, or app-store publishing is authorized by this plan alone.

## Development approach

Keep one repository and one Flutter app package, using `supabase_flutter` for backend access. Small Supabase Edge Functions remain server-side Deno/TypeScript; this does not add a second application or separate backend service. Add `lib/`, native iOS/Android projects and the `supabase/` directory only when implementation starts. Begin with local development and synthetic test data; progress through the acceptance gates before inviting real owners or tenants. Pin the tested Flutter SDK and dependency versions and commit `pubspec.lock` when scaffolding. See the roadmap for the proposed layout and quality checks.

Plan researched on **1 October 2026**. Recommendations are design choices, not claims that the product already exists. Technical references and current Supabase changes are linked in the architecture document.

