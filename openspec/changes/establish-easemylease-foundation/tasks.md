## 1. Resolve bounded gates and establish the implementation baseline

- [ ] 1.1 Finalize G08 technical subtype/ranking configuration; verify answered returning-login choice, required one–two photos per applicable room/area and D05/D06 social-first inclusive OTP policy remain authoritative
- [ ] 1.2 Resolve G01–G05 commercial/legal/provider/secure-evidence inputs before affected live features; verify unset prices, unapproved data collection and unconfigured providers stay disabled
- [ ] 1.3 Approve the reviewed engineering design and pin OpenSpec/Flutter/client tooling; verify strict OpenSpec, requirement/test traceability and scope exclusions before coding

## 2. Shared backend and two app shells

- [ ] 2.1 Scaffold customer and staff Flutter apps with shared typed domain/data/design packages and pinned dependencies; verify both iOS/Android builds, analyzer and widget smoke tests
- [ ] 2.2 Create local synthetic Supabase migrations with constraints, grants/RLS and restricted RPCs; verify fresh reset, direct API denial and cross-account/PIN fixtures
- [ ] 2.3 Implement secure session storage, routing and account-switch cleanup in both apps; verify locked storage, deep-link cancellation, stale permission and process restart
- [ ] 2.4 Implement command idempotency/audit/outbox/error primitives; verify replay before stale-version checks, revoked replay denial, payload mismatch and rollback on audit failure

## 3. Passkeys, setup and recovery

- [ ] 3.1 Complete T01 Google/Apple-or-passkey returning login and native passkey spike for both app origins/platforms; verify no routine OTP, fresh sensitive-action proof, required signed UV, wrong-account rejection and direct bypass denial
- [ ] 3.2 Implement Google/Apple-authenticated signup/new-device phone binding and dual cap of 3/account/day AND 3/phone/day at Asia/Kolkata midnight; verify all failures count, no free resend, concurrent phone/account switching, rollover, same-intent retries and direct Auth denial
- [ ] 3.3 Implement action-bound listing proof with expiry/single-use and server-owned intent mapping; verify wrong purpose/listing/revision, replay, cancellation and lost-response recovery
- [ ] 3.4 After G03/G04, implement central exceptional recovery and purpose-restricted document intake; verify tenant ID versus lister ID+property papers, incident-specific police/alternative evidence and no routine listing document bundle
- [ ] 3.5 Complete T02 same-account phone/provider-linking and recovery/reset/session review; verify account collision non-enumeration, partial failures cannot grant access, and no OTP/credential/evidence contents enter logs

## 4. Listing content, moderation and discovery

- [ ] 4.1 Implement residential whole-home/room and commercial forms, saved editable 11-month residential default, explicit commercial term and structured charge/amenity fields; verify category switching and schema validation
- [ ] 4.2 Implement required one–two photos per applicable room/area and area-based non-room sections, YouTube URL validation and optional floor plan; verify missing/third-photo rejection, inapplicable-section handling, quarantine and private identifier redaction
- [ ] 4.3 Implement authority declaration, concern-only proof, manual approval and proposed/approved revision separation; verify immediate price/availability updates survive concurrent older content approval
- [ ] 4.4 Implement reports, team-first decisions, rejection reasons and resubmission; verify reports cannot auto-hide and reviewer PIN scope is enforced
- [ ] 4.5 Implement public society/floor search, filters, configured completeness and tie ordering, verified-contact gate and private favourites; verify no unit/contact leakage, no saved-search alerts and tier cannot override relevance
- [ ] 4.6 Implement reminder/reconfirmation/30-day pause jobs; verify stale sweep races, archive counting and reconfirmation cannot bypass admin/review/plan restrictions

## 5. Listing entitlements and subscriptions

- [ ] 5.1 Implement account-wide 1/5/25 quota create/copy/archive/restore transactions; verify every tier boundary with real simultaneous requests and mixed residential/commercial inventory
- [ ] 5.2 Implement deterministic newest-created retention for every paid-end downgrade and failed-renewal→Free, without owner selection; verify Max→Pro5, paid→Free1, creation races, preserved history and no automatic draft publication
- [ ] 5.3 Implement configurable monthly/annual price snapshots and consented renewal/cancellation after G01/G02; verify unset price refusal, shown totals, paid access through cancellation period, no automatic proration, mandatory-refund exceptions and provider-compliant purchase flow
- [ ] 5.4 Implement authenticated order-aware billing reconciliation and entitlement updates; verify duplicate/forged/stale events, uncertain payments and approved failed-renewal Free transition and verified required-refund/provider entitlement mapping

## 6. Staff and viewing facilitation

- [ ] 6.1 Implement staff self-application and consented GPS-to-PIN mapping with central exception review; verify denied/inaccurate location leaves permissions pending
- [ ] 6.2 Implement fixed one-PIN staff assignments, multiple staff per PIN, central fallback/reassignment and coverage switch; verify stale-token cross-PIN denial and responsibility reconciliation on staff moves
- [ ] 6.3 Implement recurring/date-exception availability, adjustable default 30-minute slots and correct lister/responsible-staff editors; verify shared slot selections never create exclusive holds
- [ ] 6.4 Implement verified-contact standard WhatsApp handoff with live assigned/central/lister routing; verify cancelled/missing WhatsApp never appears sent or confirmed and removed slots refresh safely

## 7. Fixed-quote paid coordination

- [ ] 7.1 Implement manual quote/acceptance records and immutable agreed fee; verify no active fee-change flow and separation from listing subscriptions/tenant rent
- [ ] 7.2 Implement central activation after confirmed advance fee plus assigned staff/coverage; verify one activation-based cycle and payment-before-staff does not start service early
- [ ] 7.3 After T03/G02, implement consented monthly renewal, reminder/cancellation and paid-end nonpayment transition; verify calendar boundaries, duplicate/out-of-order events and no invented grace/backdating
- [ ] 7.4 Implement payment-and-staff-gated resumption and central handover of badge/contact/calendar responsibility; verify listing/history survives service end and revoked staff cannot act

## 8. Secure mobile delivery and release evidence

- [ ] 8.1 Complete private evidence lifecycle, live-authorized file serving and G04 retention/deletion procedures; verify guessed paths, wrong purpose, partial uploads and warm-cache revocation
- [ ] 8.2 Implement in-app operational inbox and best-effort push only after approved setup; verify lost push, revoked recipients, account-switched devices and no non-OTP platform WhatsApp
- [ ] 8.3 Complete accessible loading/error/offline/pending states in both apps; verify VoiceOver/TalkBack, large text, Back/Cancel, picker/process interruption and original-key retry
- [ ] 8.4 Run exact-revision requirement-linked unit/widget/RLS/Edge/concurrency/integration tests; report passed/failed/blocked/not-run evidence without calling document validation application testing
- [ ] 8.5 Complete G07 performance/support/incident targets and database-plus-Storage recovery/rollback rehearsal; verify restored hashes and wrong-project/MFC target rejection
- [ ] 8.6 Obtain separate approval for actual environments, credentials, paid services, real-user evidence and store/pilot publication; verify all relevant G/T gates before enabling advertised journeys

All implementation tasks remain unchecked. This documentation delivery is not approval to provision, collect documents, charge users or deploy.

## Workflow follow-up

- After implementation is complete and verified, archive the change through OpenSpec and reconcile the implemented main specifications
