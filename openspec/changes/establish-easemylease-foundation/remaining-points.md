# Remaining decisions and launch checklist

The product decisions through 7 October are consolidated. This is a short, deduplicated queue, not a request to revisit approved features. Discussion should continue **one question at a time, with a recommendation and reason**.

## 1. Product-policy questions in this batch are answered

- One or two photographs are required per applicable room/area; non-room properties use relevant area-based sections. Floor plans stay optional
- Returning users may choose Google/Apple or an enrolled passkey. Listing/specified sensitive actions still require fresh passkey proof. Google/Apple-before-phone/new-setup OTP and inclusive dual quotas remain
- All downgrades retain the newest-created N currently non-archived listings, without an owner-selection override. Failed Pro/Max renewal falls to Free at paid-period end; excess deactivate with history and drafts do not auto-publish
- Voluntary mid-cycle Pro/Max cancellation stops future renewal while paid access continues to the paid month/year end. No automatic prorated refund for unused time; refunds required by applicable law or the provider/app store are still honored
- Every admitted new setup OTP attempt counts toward both account and phone caps, including failed/unknown sends. Same-intent retries never create another count/send. The failed-send exemption proposal is superseded

There is no additional product-policy question being introduced here. The lists below are remaining launch values, compliance/setup work and engineering evidence, not another optional-feature questionnaire.
## 2. Launch configuration, not more feature brainstorming

- **Commercial values:** configure actual Pro/Max monthly and annual amounts, currency/taxes and any explicit annual discount before public sale. Configurable pricing and deferred amounts are already approved
- **Payments:** choose the reviewed store/provider routes for listing subscriptions and quoted coordination; implement only authorized recurring mandates. Document the approved renewal/downgrade/cancellation/no-automatic-proration policy, required-refund exceptions and verifiable payment evidence
- **Business/legal/privacy:** operator identity/contact, eligibility, terms/privacy/consent and India-appropriate review of sensitive-document collection/retention. The police-document rule is EML policy, not a universal legal claim
- **Operating inputs:** enabled coordination PINs, actual work/central WhatsApp numbers, staff availability, quote acceptance records, support ownership and service scope per manually accepted quote
- **Platform inputs:** dedicated EML projects/region/budget, passkey RP domain/app association files/signing identities, WhatsApp sender/template and push setup, GPS-to-PIN provider. No MFC reuse
- **Content/ranking configuration:** relevant commercial subtype fields, non-room photo sections, transparent completeness weights and deterministic relevance/tie definitions. Preserve approved categories and relevance → completeness → tier precedence

## 3. Engineering verification owned by the implementer

- Prove both apps' native passkey enrollment/login, server-required signed UV and action-bound listing confirmation; do not substitute local biometrics or a fresh session
- Prove Google/Apple session validation, same-account phone binding/provider linking, OTP-hook/direct-endpoint bypass resistance, retry deduplication and atomic account-day plus phone-day concurrency and exceptional recovery with secure credential/session replacement
- Prove review/immediate-field version merging, stale-listing sweep races and atomic 1/5/25 downgrade/create races
- Prove PIN/property RLS and revoked-token denial, private-file/cache revocation and public unit-number redaction
- Prove recurring payment authenticity, consent, cancellation, duplicate/out-of-order events, fixed quote, paid-end Free downgrade, cancellation/refund exceptions and activation-based calendar month boundaries
- Test shared viewing slots and WhatsApp cancellation honestly; no invented message delivery or booking confirmation
- Validate accessible iOS/Android flows, secure storage, process interruption, notifications, and database-plus-Storage recovery against approved targets

## 4. Settled; do not reopen

Two Flutter apps; Google/Apple before phone/setup OTP with inclusive account-and-phone limits; retained passkey enrollment and sensitive-action proof; OS PIN fallback; refined central recovery evidence; nationwide listings/PIN coordination; manual moderation; review categories/approved-version visibility; all-non-archived quotas and downgrade retention; same core tiers; monthly/annual and consented renewals; fixed monthly coordination quote, advance payment, activation-based cycle and paid-end cessation; WhatsApp handoff/group slots; public society/floor but private unit number; favourites; optional floor plans; English UI.

No saved searches/matching alerts, in-app chat/final viewing confirmation, shared broker workspace, mandatory floor plan, fee-change workflow, or tenant money custody. Original full lease/tenant-ledger/repair proposals are not confirmed launch features and should not restart an optional-feature questionnaire.
