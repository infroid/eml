# Implementation roadmap

Reconciled 7 October 2026. The authoritative unchecked checklist is [OpenSpec tasks](../openspec/changes/establish-easemylease-foundation/tasks.md); each task includes verification. No task is marked implemented by this documentation update.

## Build order

1. Finalize remaining technical form/ranking configuration; photo, returning-login and OTP-counting rules are settled; establish both Flutter app shells, shared typed models, local synthetic Supabase grants/RLS and transaction/audit/idempotency primitives
2. Prove Google/Apple-first setup with same-account phone verification, atomic inclusive account-plus-phone quotas and native passkey/action verification, then central exceptional recovery with approved secure document/privacy procedures
3. Implement residential/commercial listings, structured media, declaration/concern evidence, manual revision-aware moderation, public projection and freshness
4. Implement 1/5/25 concurrency-safe caps, paid-end deterministic newest-created downgrade/failed-renewal Free fallback, configured monthly/annual offers and approved provider reconciliation
5. Implement staff applications, GPS/PIN manual fallback, fixed assignments, central queues and independent coordination eligibility
6. Implement availability and shared-slot direct WhatsApp handoff, with no in-app booking confirmation or invented send status
7. Implement manual fixed coordination quotes, confirmed-payment-plus-staff activation, activation-based month, consented renewals and paid-end cancellation/nonpayment/handover
8. Complete both apps' accessibility/error/offline states, authorized push/in-app updates, private evidence lifecycle and recovery/operations tests

## Release gates

- [Confirmed decisions](../openspec/changes/establish-easemylease-foundation/business-questions.md) are implemented faithfully, including explicit exclusions/corrections
- [Remaining points](../openspec/changes/establish-easemylease-foundation/remaining-points.md) separate user decisions from commercial/provider configuration and implementer verification
- Test exact-build unit/widget/analyzer, DB/RLS/constraint, Edge/API, actual concurrency and iOS/Android journeys; report blocked/not-run stages honestly
- Prove direct-API access denial, passkey UV/action binding, retry/unknown provider outcomes, immutable fixed quote and ordered billing events
- Rehearse migrations/compatible rollback and database-plus-file-byte restore; approve measurable performance/support targets
- Obtain explicit operational approval for actual hosted projects, credentials, costs, identity-document intake, payment mandates and store/pilot publication. Protect MFC

Do not add the original proposed lease/tenant-ledger/repair lifecycle, saved-search alerts, broker workspaces, in-app chat/final booking confirmation, or fee-change flows. No completion date, provider price, legal assurance or app-store acceptance is promised by this plan.
