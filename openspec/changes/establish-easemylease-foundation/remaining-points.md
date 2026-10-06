# Remaining decisions and launch checklist

The product decisions through 6 October are consolidated. This is a short, deduplicated queue, not a request to revisit approved features. Discussion should continue **one question at a time, with a recommendation and reason**.

## 1. Narrow user decisions still worth discussing

1. **OTP delivery failures (G06):** should a send known to have failed before provider dispatch consume the three-per-day allowance? Recommended distinction: do not count proven pre-dispatch failures; count provider-accepted or ambiguous outcomes, and never count the same idempotent delivery twice. This makes the hard limit enforceable without needlessly locking out setup during a verified outage. Final failure policy is still unapproved
2. **Photo minimum (G08):** is at least one photograph mandatory for every applicable room/area, or is two only the maximum? The owner specified “one–two”; record the exact submission rule, including non-room commercial types. Keep floor plans optional; that is already settled
3. **Listing-payment exception policy (G02):** finalize what a failed/expired Pro/Max renewal or a refund does to paid entitlement before enabling checkout. Requested downgrades already occur at paid-period end with the approved retained-set/newest-created fallback. Do not invent additional grace periods or refund promises

**Suggested next question:** OTP failure counting, because it is a small unresolved rule affecting signup/new-device access and the backend quota test. The existing three-per-phone/day, purposes and midnight India reset are already approved and should not be asked again.

## 2. Launch configuration, not more feature brainstorming

- **Commercial values:** configure actual Pro/Max monthly and annual amounts, currency/taxes and any explicit annual discount before public sale. Configurable pricing and deferred amounts are already approved
- **Payments:** choose the reviewed store/provider routes for listing subscriptions and quoted coordination; implement only authorized recurring mandates. Specify customer-facing payment/cancellation/refund terms and verifiable payment evidence
- **Business/legal/privacy:** operator identity/contact, eligibility, terms/privacy/consent and India-appropriate review of sensitive-document collection/retention. The police-document rule is EML policy, not a universal legal claim
- **Operating inputs:** enabled coordination PINs, actual work/central WhatsApp numbers, staff availability, quote acceptance records, support ownership and service scope per manually accepted quote
- **Platform inputs:** dedicated EML projects/region/budget, passkey RP domain/app association files/signing identities, WhatsApp sender/template and push setup, GPS-to-PIN provider. No MFC reuse
- **Content/ranking configuration:** relevant commercial subtype fields, non-room photo sections, transparent completeness weights and deterministic relevance/tie definitions. Preserve approved categories and relevance → completeness → tier precedence

## 3. Engineering verification owned by the implementer

- Prove both apps' native passkey enrollment/login, server-required signed UV and action-bound listing confirmation; do not substitute local biometrics or a fresh session
- Prove OTP-hook/direct-endpoint bypass resistance, retry deduplication, phone/day concurrency and exceptional recovery with secure credential/session replacement
- Prove review/immediate-field version merging, stale-listing sweep races and atomic 1/5/25 downgrade/create races
- Prove PIN/property RLS and revoked-token denial, private-file/cache revocation and public unit-number redaction
- Prove recurring payment authenticity, consent, cancellation, duplicate/out-of-order events, fixed quote and activation-based calendar month boundaries
- Test shared viewing slots and WhatsApp cancellation honestly; no invented message delivery or booking confirmation
- Validate accessible iOS/Android flows, secure storage, process interruption, notifications, and database-plus-Storage recovery against approved targets

## 4. Settled; do not reopen

Two Flutter apps; passkeys plus setup-only OTP; OS PIN fallback; refined central recovery evidence; nationwide listings/PIN coordination; manual moderation; review categories/approved-version visibility; all-non-archived quotas and downgrade retention; same core tiers; monthly/annual and consented renewals; fixed monthly coordination quote, advance payment, activation-based cycle and paid-end cessation; WhatsApp handoff/group slots; public society/floor but private unit number; favourites; optional floor plans; English UI.

No saved searches/matching alerts, in-app chat/final viewing confirmation, shared broker workspace, mandatory floor plan, fee-change workflow, or tenant money custody. Original full lease/tenant-ledger/repair proposals are not confirmed launch features and should not restart an optional-feature questionnaire.
