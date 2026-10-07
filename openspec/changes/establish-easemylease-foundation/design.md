## Context

This is a greenfield documentation reconciliation, based on owner decisions through 7 October 2026. There is no app, database migration, deployed backend, or implemented main OpenSpec baseline. [business-questions.md](business-questions.md) distinguishes confirmed D01–D24, G01–G09 inputs (G06/G09 resolved), and T01–T04 engineering validation. Product policy is settled where recorded; technical designs below remain reviewable proposals, not claims of implementation.

## Goals / Non-Goals

**Goals:** two focused Flutter apps sharing one Supabase application backend; an accurate nationwide marketplace; safe passkey/setup/recovery flows; manual moderation; atomic 1/5/25 entitlements; direct WhatsApp viewing facilitation; controlled PIN-scoped staff operations; fixed-fee monthly coordination; private evidence; and testable failure/retry behavior.

**Non-goals:** web/admin websites, an independent backend, shared broker workspaces, in-app chat or booking finalization, saved-search alerts, video hosting, bilingual UI, mandatory floor plans, tenant fund custody/payouts, or a coordination fee-change workflow. Original proposed in-app tenancy applications, holds, leases, tenant ledgers, repairs and inspections are outside the confirmed build. They are not silently implemented and are not represented as permanently rejected.

## Decisions

### 1. Two app shells, reusable packages, server authority

Proposed repository layout: `apps/customer`, `apps/staff`, shared Dart domain/data/design packages, and `supabase/` migrations/functions/tests. Both apps target iOS/Android only. Share models/repositories/session primitives and selected widgets without making the customer app expose staff controls. The staff binary is not an access credential. Supabase Auth, Postgres, private Storage and small Edge Functions remain the backend; no independent service is added.

Pin tested Flutter/Dart/client/plugin versions and lockfiles during implementation. Current Supabase docs expose native passkeys from `supabase_flutter` 2.15.0 with a supplied authenticator plugin, but describe the feature as experimental/beta. Runtime feasibility and supported-device matrix are explicit release gates. Neither a dependency range in this document nor CLI planning completeness proves production readiness.

### 2. Passkeys and setup OTP have different jobs

Supabase Auth remains the cryptographic identity/session authority. The confirmed setup order is **Google or Apple authentication → mobile-number entry → WhatsApp OTP verification → passkey enrollment/approved setup completion**. Require a real verified provider-backed session and server-owned EML account identity before accepting an OTP intent. A provider session alone is not completion of phone/passkey setup or listing confirmation. Returning users may choose Google/Apple or an enrolled passkey for ordinary sign-in, without routine OTP. Fresh passkey proof is still required for listing and other specified sensitive actions. An ordinary sign-in with an existing credential is distinct from invoking phone/passkey setup, whose Google/Apple-before-phone prerequisite remains.

Phone verification must attach to the already authenticated Auth user/EML account, not call a phone-sign-in path that silently creates a second user or replaces the social session. Use the supported authenticated phone-update/verification flow, tested against pinned Auth/Flutter versions and the actual hook target payload. Server-bound setup intents carry account, normalized target phone, purpose and immutable payload; changing session/target invalidates reuse. Direct Auth update/send/resend routes must meet the same intent/quota policy, not trust a mobile screen gate.

Use Supabase-supported verified identity linking where applicable. Do not assume Google email and Apple's private-relay email match or auto-merge distinct users using client email/phone text. Verified linked provider identities resolve to one stable EML quota owner. Linking/recovery must preserve known account/phone usage and data; unknown cross-account binding requires controlled ownership resolution with non-enumerating responses. Do not claim perfect detection of one human using wholly unrelated identities/phones. OAuth/provider configuration and persistent grants remain separately approved setup, not changes made by this document.

For every passkey-protected listing action, the proposed Edge workflow creates an intent bound to account, operation, listing and relevant revision, associates it with a Supabase Auth challenge, verifies the assertion through Auth, checks returned identity and the signed user-verification flag, and issues a short-lived single-use application proof. The mutation consumes that proof atomically with the listing change. A generic recent session or local `local_auth` boolean is insufficient. A cancelled, expired, wrong-account or already-consumed ceremony produces no confirmation.

Current Auth source uses user-verification **preferred**. Therefore the client requesting a biometric/PIN prompt does not establish backend-required verification. T01 must prove required signed UV, intended-action binding and denial of direct bypass, or choose another reviewed implementation within the approved Supabase boundary. Do not change managed Auth tables or weaken the requirement to make a prototype pass. Passkeys accept OS PIN/passcode as approved; do not claim the server learns which fingerprint/face was used or that a passkey is necessarily device-bound. Do not assume passkey login automatically yields Supabase `aal2`.

Both native apps need stable RP/origin and platform association configuration. Shared backend identity does not by itself authorize both app identifiers/origins. Domain association files may be hosted without a web app, but hosting/signing/credential configuration remains an approved setup step.

### 3. Inclusive account-and-phone budget and delivery uncertainty

Normalize phone numbers to E.164, protect raw values, and maintain separate durable counters for `(EML account, Asia/Kolkata date)` and `(keyed phone digest, Asia/Kolkata date)`. Each new eligible setup intent consumes one slot in **both** counters; either cap of three can reject the send. Signup/new-device setup share the limits. Switching phone targets cannot reset the account counter; switching linked provider identity cannot create a new quota owner; another account targeting the same phone still meets the phone cap. Reinstall, device time and account recreation do not reset known phone/account usage.

After validating authenticated eligibility and a syntactically valid target, the server accepts a new immutable OTP-send intent by locking both counters in stable order, checking both below three, and incrementing both with the durable intent/event record atomically **before dispatch**. Commit that reservation independently of the enclosing Auth phone-update/verification transaction, so an Auth error or rollback cannot refund either counter. Every accepted attempt counts, including provider rejection, proven pre-dispatch delivery failure and unknown outcome. Do not refund a slot on failure. Malformed/unauthorized/quota-rejected requests do not cause dispatch or a partially incremented counter; they are not admitted OTP attempts.

Transport retries of the same account/purpose/key/target/payload return or reconcile the original reservation and outcome, with no second budget debit and no extra provider send. A terminal failed attempt is not reused as a free resend; a user-requested resend is a new counted intent. Dispatch ownership/lease and provider idempotency must prevent duplicate sends after worker crashes. Unknown delivery is reconciled, never blindly retried. A retry crossing midnight retains its original reservation; only a new admitted attempt belongs to the new day. The UI shows the account's remaining allowance/reset and safe target eligibility without exposing another account's phone usage.

A signed Send SMS HTTP Auth Hook can replace delivery with approved WhatsApp transport while retaining Auth verification. Validate raw-body signature/time, trusted target phone, provider-backed setup account and server-owned intent. Hook event deduplication must be proven for the deployed version rather than assuming an HTTP webhook ID stays stable. No client-supplied actor/provider metadata may select budget keys. Fail closed if the hook cannot match a permitted intent or prove the account. No raw OTP/body containing it is stored or logged. Native Twilio Verify's India fallback cannot be assumed compatible with WhatsApp-only delivery; provider/template behavior remains a launch gate.
### 4. Exceptional recovery is purpose-specific sensitive processing

Central admin handles loss of both passkeys and registered-phone access. Tenant evidence: government ID. Lister evidence: government ID plus property registration document. For actual lost/stolen phone/SIM, request appropriate police documentation; deactivated/reassigned-number cases use centrally reviewed alternative evidence. This is the owner's EML policy, not a universal law requiring FIRs for app recovery. Do not make property papers a tenant requirement or make this bundle routine listing verification.

Proposed security controls: case-bound private uploads; central recovery-review permission; identity/account-history matching without inventing another mandatory tenant upload; limited retention and redaction; no automatic recovery from document possession; explicit audited approval; replacement-phone verification/passkey setup; revocation of compromised sessions/credentials under a tested procedure. Administrative limits, session invalidation timing, reviewer separation and retention are technical/legal gates T02/G03/G04. Do not collect real documents until those gates and secure intake exist.

### 5. Listing data separates reviewed content from immediate fields

Use one accountable lister per listing and stable property/unit references, without shared broker-team workspaces. A room is a listing inventory type distinct from a whole home; it can reference a parent property/shared-area description, but the app does not guarantee exclusive tenancy inventory because final arrangements happen outside EML.

Keep an immutable approved-content revision and a separate proposed revision. Content review covers photos, description, location and type. Keep public price/availability as authorized versioned immediate fields; approving older content must not overwrite newer immediate fields. Initial publication requires current passkey confirmation, authority declaration, quota, validated media and manual review. Rejection is editable/resubmittable. Staff concerns can request purpose-restricted proof; a declaration/phone check is not a verified-title guarantee.

Public projection intentionally includes society/building/floor and approved location fields, while excluding house/unit number, private contact and evidence. Strip private identifiers from public photos/descriptions too. Room-sharing descriptions must use approved non-identifying facts rather than expose an existing occupant's identity. Require one or two images per applicable room/area; use relevant area-based sections for non-room properties without inventing nonexistent rooms. Floor plans remain optional. YouTube URLs are validated external links; no arbitrary server-side URL fetching/video hosting.

### 6. Quota and downgrade semantics

Count all non-archived listings in both categories against the same account: draft, pending, rejected, published and paused. Archive releases capacity; restore reacquires it. All changes that could increase count lock the account entitlement and evaluate current effective policy transactionally. Do not let cached counters, client tiers or staff actions create extra allowance.

At every downgrade's paid-period end, retain the newest `created_at` N currently non-archived listings allowed by the resulting tier, with stable ID tie-break; no owner selection overrides this rule. Failed Pro/Max renewal transitions to Free and retains one. Creation time is immutable and edits do not reorder it. Proposed internal mapping: excess become `archived` with `archive_reason=plan_downgrade`, preserving their former state/revisions and displaying **disabled by plan**. This reconciles the approved non-archived counting with history-preserving disabling; it is an engineering representation, not a new business rule. Restoring cannot bypass review/freshness. Both downgrade and create use the same quota lock.

### 7. Discovery and freshness

Search filters and relevance precede completeness; use completeness only among similarly relevant results and tier only on the remaining tie, then stable ID. G08 defines relevance bands and transparent applicable-field weights. Unspecified/inapplicable fields must not fabricate values or make a land listing lose points for a nonexistent bedroom. “Listing completeness” is not property quality or title verification.

Store last availability reconfirmation separately from general edits. A scheduler rechecks the current value under lock before pausing a listing at the 30-day boundary. Ordinary price/content edits do not silently reset freshness. One-tap reconfirmation can clear freshness pause only if moderation, plan and admin-visibility conditions allow. Publish/republish freshness initialization is an explicit tested implementation rule, not permission to revive hidden content.

### 8. Availability is not exclusive booking inventory

Availability rules are weekly windows with local timezone, adjustable slot duration defaulting to 30 minutes, and dated exceptions. Staff maintain managed calendars; listers maintain self-managed ones. Multiple users can select one slot. No capacity decrement, exclusive hold, in-app confirmation/decline or attendance state is inferred.

Contact resolution rechecks account, listing visibility and service/assignment status, then builds a standard user-sent WhatsApp message with listing/time. Opening the link proves only handoff, not sending or agreement. A removed slot is no longer offered; old messages remain outside EML's control. Any retained handoff telemetry must be truthfully labelled and minimized, not presented as booking conversion. Managed routing goes to assigned work contact, central fallback if unavailable, and a controlled lister handover at service end.

### 9. PIN hierarchy and service eligibility

Staff apply themselves. With explicit device permission, onboarding GPS is mapped to PIN; mapping failure/ambiguity goes to central resolution while application stays pending. Persist approved PIN, not live tracking-derived permissions. One current PIN per regular staff member; many staff may share one PIN. Central admin handles cross-PIN reassignment and unstaffed-PIN moderation.

Separate (a) membership/PIN assignment, (b) property responsibility, and (c) PIN coordination-enabled flag. PIN peers may moderate within their allowed scope but responsibility-only calendar/service actions require the assigned property relationship. One responsible staff member per managed property; central can reassign. Removal/reassignment uses live authorization, updates routing, and flags existing paid obligations for handover rather than silently deleting service.

### 10. Two paid products, no tenant fund handling

Listing subscriptions and per-property coordination subscriptions are separate. Pro/Max use configured monthly/annual price versions, consented auto-renewal, reminders and easy cancellation. Actual amounts/taxes/discounts, stores/providers and payment reconciliation remain G01/G02; failed renewal uses the approved paid-end Free transition. Voluntary mid-cycle Pro/Max cancellation has no automatic unused-time/prorated refund while paid access continues until the paid month/year end. Refunds required by law or provider/store decisions must still be honored and reconciled; this is not an absolute no-refund policy. Disabled checkout is safer than treating missing configuration as zero-price or payment success.

Coordination uses a manually prepared and accepted quote: scope, fixed monthly fee, currency, timeline and approval provenance. No fee-change workflow. Confirmed advance payment plus staff assignment, coverage and central approval allow activation; full paid month begins then. Calendar-month anniversary/end-of-month handling is a reviewed T03 implementation contract. Cancellation/nonpayment stops service at paid-period end; failed renewal prompts payment; resumption waits for payment and staff availability and does not backdate the unpaid gap. Paid future activation failures/refund handling remain commercial/provider launch terms, not guessed behavior.

Provider callbacks are authenticated, idempotent and order-aware; client success screens are not payment confirmation. A manual external payment-confirmation route, if used, needs G02-approved reconciliation authority/evidence. Store integer minor units/currency and immutable commercial snapshots; no tenant rent/deposit accounting tables, bank-transfer/custody/payout APIs, or guarantees are added.

## Risks / Trade-offs

- Experimental native passkeys and preferred-UV defaults require proof, not UI assumptions
- Phone possession and recovery documents do not prove perfect unique-person identity; guard takeover without inventing unsupported assurances
- Manual nationwide moderation needs central fallback and operational staffing
- Outside-WhatsApp finalization limits analytics/control; report only known facts
- Fixed quoted service plus staff availability demands clear handover and payment reconciliation
- Signed URL/CDN and device caches can outlive revocation; use live-authorized serving for sensitive evidence and never claim downloaded copies can be recalled

## Migration Plan

No runtime migration occurs in this delivery. Implementation begins locally with synthetic fixtures and adds migrations, constraints, grants, RLS, functions, tests and typed models together. No objects are written into managed schemas except supported policy/config integration. Keep main `openspec/specs/` empty until verified implementation is archived.

Hosted environments, credentials, payments, domain changes and store publication require separate operational approval. Preflight explicitly rejects MFC/unrelated targets. Production needs the applicable G/T gates, exact-build tests, database-plus-Storage restore, compatible app/backend rollout and non-destructive rollback plans.

## Blocking Decisions and Verification

[remaining-points.md](remaining-points.md) groups the small remaining business choices, launch configuration and engineering verification. It does not reopen settled decisions or ask the owner to choose libraries/locking algorithms. [data-and-command-contracts.md](data-and-command-contracts.md) and [access-and-test-matrix.md](access-and-test-matrix.md) carry implementation detail.
