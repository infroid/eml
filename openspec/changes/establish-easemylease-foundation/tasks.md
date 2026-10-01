## 1. Resolve policy gates and approve the change

- [ ] 1.1 Review recorded Q01–Q03 answers and answer Q04–Q08 plus Q25–Q26 before implementing identity, listing counts, commercial details, or listing proof; verify every answer updates its requirements and acceptance cases
- [ ] 1.2 Answer Q10–Q19 for the affected rental, authority, care, financial, and privacy features; verify no business-dependent default remains implicit
- [ ] 1.3 Decide whether paid checkout/optional integrations are in scope through Q09/Q20/Q24; verify deferred features remain disabled and UI makes no invented offer
- [ ] 1.4 Approve this proposal/design for implementation after independent review; run pinned strict OpenSpec validation and verify links, requirement IDs, question gates, and traceability

## 2. Scaffold and secure the local foundation

- [ ] 2.1 Create the single Flutter iOS/Android package, pin tested SDK/dependencies and lockfile, and configure analyzer/format/unit/widget checks; verify fresh local setup without production services
- [ ] 2.2 Add local Supabase migrations, synthetic actor fixtures, explicit grants/RLS, safe function permissions, and typed Dart repository contracts; verify fresh reset and cross-owner/org denial tests
- [ ] 2.3 Implement session repository, native secure storage, sign-out/account-switch cleanup, and app-link coordinator; verify locked storage, duplicate/expired links, process restart, and stale permission behavior
- [ ] 2.4 Add command/idempotency/audit/outbox primitives and safe error mapping; verify rollback, lost responses, changed-payload conflicts, no service secrets in app/logs, and direct RPC bypass denial

## 3. Implement identity and both WhatsApp purposes

- [ ] 3.1 After Q04/Q05/Q10/Q19, implement identity mapping, reviewed account status/recovery, and scoped invitations/memberships; verify wrong recipients, revoked roles, phone recovery, and cross-account reads
- [ ] 3.2 After Q05/Q22 provider approval, integrate signed Supabase Auth delivery hook and common budget reservation without relying on uncommitted Auth rows; verify first three/fourth, direct endpoint bypass, parallel final slot, day reset, and accepted/failed/unknown delivery
- [ ] 3.3 After Q26, implement separate cryptographic listing challenges and action-bound proof consumption through the same approved budget policy; verify wrong actor/phone/purpose/listing/revision, expiry, attempt limits, replay, and sign-in-code rejection
- [ ] 3.4 Document provider configuration, rollback, secret handling, and monitoring; verify staging delivery only with authorized test destinations and confirm no unintended SMS fallback

## 4. Implement categories, listings, and entitlement safety

- [ ] 4.1 After Q25, implement property/unit identity and separate residential/commercial forms/search, editable 11-calendar-month residential default, and explicit commercial term input; verify reload, category switch, invalid relationships, and term snapshots
- [ ] 4.2 After Q06/Q07, implement 1/5/25 quota transactions for create/copy/restore/transfer/downgrade; verify concurrent boundary tests for all tiers and combined category usage
- [ ] 4.3 After Q08/Q26, implement versioned submission/review/publication, revision-bound confirmation, moderation/report queue, and archive behavior; verify stale approval, proof mismatch, private visibility, and unchanged active leases
- [ ] 4.4 After Q19, implement quarantine/sanitized listing media and public projections; verify type/size/content checks, EXIF/private-field removal, cross-owner access, and search/count leakage
- [ ] 4.5 Add plan UI and, only after Q09/Q21/Q22, approved purchase integration; verify no invented price, forged grants, replayed/out-of-order billing events, and effective entitlement reconciliation

## 5. Implement rental lifecycle and optional coordination

- [ ] 5.1 After Q11/Q12, implement viewing/application/review states and consent boundaries; verify reschedule/withdrawal races, applicant isolation, and approval without inventory hold
- [ ] 5.2 After Q13/Q25, implement offers, shared allocation exclusion constraints, hold expiry/conversion, and contract parties/representatives; verify competing accepts, adjacent terms, stale sweep, and unauthorized company representation
- [ ] 5.3 After Q13/Q19/Q21, implement execution evidence, versioned terms, inspections/handover prerequisites, and lease activation; verify missing evidence, duplicate activation, and immutable executed terms
- [ ] 5.4 After Q11/Q15/Q21, implement opt-in coordination agreements and scoped staff assignments with truthful badges; verify plan/service separation, self-managed paths, and no money-custody actions
- [ ] 5.5 After Q14/Q17, implement renewal/notice/party changes/move-out/closure and responsibility handover; verify allocation conflicts, historical document separation, disputes, and advertisement archive independence

## 6. Implement informational financial records

- [ ] 6.1 After Q16, implement approved schedules, local-date math, minor-unit/currency validation, and uniquely generated charges; verify short months/leap years, backfill/retry, and no unapproved fees
- [ ] 6.2 After Q11/Q17, implement evidence submission, authorized verification, allocations, and immutable reversal/replacement; verify unverified evidence does not change balance, double posting, parallel partial allocations, and cross-lease/currency denial
- [ ] 6.3 After Q16/Q17, implement separate deposit/deduction/external-refund records and disputes; verify no rent netting or executed refund, overpayment policy, and settlement review gates
- [ ] 6.4 Implement approved owner/tenant summaries with reconciled source records; verify aggregate isolation and labels that distinguish obligations, verified external events, disputes, and externally recorded settlements

## 7. Implement care, documents, and privacy

- [ ] 7.1 After Q18, implement maintenance triage, approval ceilings, quote revisions, permitted emergency guidance, and reopen/closure; verify no stale spending permission and no false emergency dispatch promise
- [ ] 7.2 Implement versioned inspection comparisons/acknowledgments under Q14/Q18; verify acknowledgment does not imply liability or extend to changed findings
- [ ] 7.3 After Q19, implement private typed document associations, quarantine/finalization, live-authorized serving for revocation-sensitive files, and approved retention; verify guessed paths, wrong grants, interrupted uploads, warm-cache revocation, and no executed overwrite
- [ ] 7.4 After Q19/Q21, implement consent history, deletion/export requests, legal holds, and category cleanup; verify active-contract retention review and third-party export redaction

## 8. Complete mobile and reliability acceptance

- [ ] 8.1 Implement all core loading/empty/offline/error/pending/permission-lost states and safe draft retention; verify network interruption, double tap, Back/Cancel, picker loss, and original-key retry on iOS/Android
- [ ] 8.2 Verify VoiceOver/TalkBack, large text, focus/error announcements, contrast, touch targets, and OTP paste across core journeys; document and fix blocking accessibility failures
- [ ] 8.3 After Q20/Q22/Q24, implement approved external notifications using the in-app inbox as source; verify lost push, revoked recipient, duplicate worker attempts, account-switched devices, and safe notification taps
- [ ] 8.4 Implement sanitized observability, bounded retries, reconciliation/dead-letter tools, and audit checks; verify provider outages, worker crashes, job replay, and redaction

## 9. Release only after business and operational approval

- [ ] 9.1 Answer Q21–Q23 and approve dedicated EaseMyLease organization/project/region/budget/providers before provisioning; verify target allowlist rejects MFC and every unrelated environment
- [ ] 9.2 Run the full requirement-linked unit/widget/RLS/Edge/concurrency/integration suite against the exact release candidate; report passed, failed, blocked, and not-run tests without conflating documentation validation with product tests
- [ ] 9.3 Complete database-plus-Storage recovery drill, migration/rollback rehearsal, dependency/security review, and approved performance/device targets; verify object hashes and RPO/RTO evidence
- [ ] 9.4 Review legal/privacy/app-store disclosures, provider consent, support ownership, and all unresolved decision gates; verify no advertised journey depends on disabled behavior
- [ ] 9.5 Obtain explicit operational approval for real-user pilot/store distribution, run approved end-to-end residential/commercial journeys, and only then archive implemented specifications through OpenSpec after verification

No implementation task is marked complete by this documentation delivery. Existing writing/CLI checks are recorded in `docs/openspec-validation.md`; they do not authorize or imply any task above was implemented.
