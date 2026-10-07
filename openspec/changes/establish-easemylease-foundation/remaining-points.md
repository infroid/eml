# Remaining decisions and launch checklist

The product decisions through 7 October are consolidated. This is a short, deduplicated queue, not a request to revisit approved features. Discussion should continue **one question at a time, with a recommendation and reason**.

## 1. Narrow user decisions still worth discussing

1. **Photo minimum (G08):** is at least one photograph mandatory for every applicable room/area, or is two only the maximum? Recommendation: require one clear photo for each applicable room/area and permit a second, with area-based sections for non-room properties. This makes listings useful without overcrowding. The exact validation rule is still unapproved; floor plans are already optional
2. **Listing-payment exception policy (G02):** finalize what a failed/expired Pro/Max renewal or a refund does to paid entitlement before enabling checkout. Requested downgrades already occur at paid-period end with the approved retained-set/newest-created fallback. Do not invent extra grace periods/refund promises
3. **Ordinary returning login (G09):** Google/Apple authentication before phone/setup OTP is now confirmed. Clarify later whether returning users may choose Google/Apple alongside passkeys or whether social sign-in is only for onboarding/new-device setup. Preserve passkey enrollment and listing/sensitive-action verification; do not silently replace those with OAuth-only approval

**Suggested next question:** the photo minimum, because it is the next small unresolved publication rule. Discuss the distinct returning-login ambiguity before finalizing that login UX; do not re-ask whether Google/Apple comes before phone entry.

**Answered on 7 October:** all-inclusive three new OTP attempts per account AND per phone/day, including failed/unknown sends, after Google/Apple authentication, with the existing midnight Asia/Kolkata reset. The earlier failed-send exemption recommendation is superseded. Same-intent transport retry is deduplicated and cannot cause an additional send; a new resend consumes a new attempt.
## 2. Launch configuration, not more feature brainstorming

- **Commercial values:** configure actual Pro/Max monthly and annual amounts, currency/taxes and any explicit annual discount before public sale. Configurable pricing and deferred amounts are already approved
- **Payments:** choose the reviewed store/provider routes for listing subscriptions and quoted coordination; implement only authorized recurring mandates. Specify customer-facing payment/cancellation/refund terms and verifiable payment evidence
- **Business/legal/privacy:** operator identity/contact, eligibility, terms/privacy/consent and India-appropriate review of sensitive-document collection/retention. The police-document rule is EML policy, not a universal legal claim
- **Operating inputs:** enabled coordination PINs, actual work/central WhatsApp numbers, staff availability, quote acceptance records, support ownership and service scope per manually accepted quote
- **Platform inputs:** dedicated EML projects/region/budget, passkey RP domain/app association files/signing identities, WhatsApp sender/template and push setup, GPS-to-PIN provider. No MFC reuse
- **Content/ranking configuration:** relevant commercial subtype fields, non-room photo sections, transparent completeness weights and deterministic relevance/tie definitions. Preserve approved categories and relevance → completeness → tier precedence

## 3. Engineering verification owned by the implementer

- Prove both apps' native passkey enrollment/login, server-required signed UV and action-bound listing confirmation; do not substitute local biometrics or a fresh session
- Prove Google/Apple session validation, same-account phone binding/provider linking, OTP-hook/direct-endpoint bypass resistance, retry deduplication and atomic account-day plus phone-day concurrency and exceptional recovery with secure credential/session replacement
- Prove review/immediate-field version merging, stale-listing sweep races and atomic 1/5/25 downgrade/create races
- Prove PIN/property RLS and revoked-token denial, private-file/cache revocation and public unit-number redaction
- Prove recurring payment authenticity, consent, cancellation, duplicate/out-of-order events, fixed quote and activation-based calendar month boundaries
- Test shared viewing slots and WhatsApp cancellation honestly; no invented message delivery or booking confirmation
- Validate accessible iOS/Android flows, secure storage, process interruption, notifications, and database-plus-Storage recovery against approved targets

## 4. Settled; do not reopen

Two Flutter apps; Google/Apple before phone/setup OTP with inclusive account-and-phone limits; retained passkey enrollment and sensitive-action proof; OS PIN fallback; refined central recovery evidence; nationwide listings/PIN coordination; manual moderation; review categories/approved-version visibility; all-non-archived quotas and downgrade retention; same core tiers; monthly/annual and consented renewals; fixed monthly coordination quote, advance payment, activation-based cycle and paid-end cessation; WhatsApp handoff/group slots; public society/floor but private unit number; favourites; optional floor plans; English UI.

No saved searches/matching alerts, in-app chat/final viewing confirmation, shared broker workspace, mandatory floor plan, fee-change workflow, or tenant money custody. Original full lease/tenant-ledger/repair proposals are not confirmed launch features and should not restart an optional-feature questionnaire.
