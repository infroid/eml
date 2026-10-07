# Establish the EaseMyLease mobile product foundation

## Why

EaseMyLease needs a precise implementation contract for the business decisions confirmed on 1–7 October 2026. The October 1 document mixed confirmed marketplace requirements with a proposed full rental-management lifecycle. This reconciliation incorporates the subsequent answers, preserves their overrides, and keeps unapproved expansion out of the active build plan.

**Status: approved product decisions, proposed technical implementation, no implemented application.** This remains a greenfield OpenSpec change. Documentation publication does not provision services, accept provider terms, authorize payments, or deploy software.

## What Changes

- Two Flutter/Dart iOS/Android apps: customer/lister and separate EML staff/admin, sharing Supabase and reusable code
- Nationwide residential/commercial listings; whole homes and individual rooms; broad commercial categories with structured fields
- Google/Apple authentication before phone entry/setup OTP; passkey enrollment and listing/sensitive-action proof remain, including OS PIN/passcode fallback. Returning users may choose Google/Apple or passkey sign-in; sensitive-action passkey proof remains
- Atomic all-inclusive limits of three setup OTP attempts per account AND per phone/day, including failed sends, resetting at midnight Asia/Kolkata; no extra allowance from phone/provider switching; controlled exceptional recovery
- Manual listing approval, revision-aware edit review, all-non-archived listing quotas, deterministic newest-created downgrade retention and failed-renewal Free fallback, and 30-day availability freshness
- Free/Pro/Max 1/5/25 with equal core features; configurable Pro/Max monthly/annual pricing and consented auto-renewal; relevance/completeness/tier tie ordering; no automatic voluntary-cancellation proration with paid access preserved and required refund exceptions honored
- Free browsing and tenant enquiries; verified-account WhatsApp contact; availability calendar with direct user-sent WhatsApp handoff rather than in-app booking confirmation
- PIN-scoped staff applications, GPS-to-PIN onboarding, central oversight, per-PIN coordination switch, and one responsible staff member per managed property
- Separate fixed-quote monthly coordination service, advance payment, activation-based cycle, consented auto-renewal, and paid-period-end cancellation/nonpayment behavior
- Sensitive evidence security, push plus in-app operational notifications, accessible mobile UX, idempotency, tests and deployment gates

## Capabilities

### New Capabilities

- `identity-access`: social-first account setup, passkeys, dual-budget inclusive OTP, recovery and live permissions
- `listings-discovery`: categories, structured content, moderation, media, freshness, discovery, favourites and public/private fields
- `plan-entitlements`: 1/5/25 caps, subscription lifecycle, configurable pricing and downgrade retention
- `viewing-handoff`: availability rules, shared slots and truthful external WhatsApp handoff
- `managed-coordination`: coverage eligibility, fixed quotes, payment-backed service cycles and routing/handover
- `staff-operations`: self-application, GPS/PIN assignment, scoped moderation and central administration
- `mobile-platform`: two-app architecture, private evidence, reliability, notifications, accessibility, tests and operations

### Modified Capabilities

None. No implemented main specification exists. These are revisions to the original unimplemented change, not migrations of a deployed product.

## Impact

Only documentation changes in this delivery. Existing narrative docs, decision register, requirements, design, data/command contracts, access/test matrix, and unchecked tasks are reconciled together. `openspec/specs/` remains empty until an implementation is completed, verified and archived.

The earlier proposed `rental-lifecycle`, `financial-records`, and `property-operations` deltas are retired from the active change. In-app applications, lease execution, inventory reservations, tenant rent/deposit ledgers, repairs and inspections were not established as approved launch requirements. They are not declared permanently rejected; they require a separate explicit scope decision. See [reconciliation.md](reconciliation.md) for ID history.

Explicitly rejected/superseded: routine listing/sign-in OTP, in-app chat or final viewing confirmation, shared broker/business workspaces, saved searches/matching-property alerts, mandatory floor plans, bilingual UI, and a managed-fee-change workflow. No rent/deposit custody or owner payouts are introduced. EML's own listing/coordination fees are separate commercial products.

## Acceptance

Every active requirement must have WHEN/THEN scenarios, an implementation/test mapping, and explicit unresolved gates where needed. Business choices are recorded in [business-questions.md](business-questions.md); security/engineering proposals and launch inputs are separately labelled. Validation is structural and does not claim runtime tests passed.
