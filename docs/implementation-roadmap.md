# Implementation roadmap

This is a staged build plan for the complete intended product. Each stage leaves working, tested functionality; the stages do not imply that incomplete financial or access controls are acceptable for real users.

The [OpenSpec gated task list](../openspec/changes/establish-easemylease-foundation/tasks.md) and [stable question register](../openspec/changes/establish-easemylease-foundation/business-questions.md) now provide the detailed implementation sequence. This narrative does not approve unresolved recommendations.

## 1. Decisions and external prerequisites

### Confirm before building the affected feature

1. **Listing policy:** approve which states count toward Free 1 / Pro 5 / Max 25, whether publication requires moderation, and downgrade/expiry behavior. Set prices, taxes, billing period, cancellation/refund policy and the store-compliant subscription purchase approach before adding checkout
2. **WhatsApp confirmation:** both sign-in and separate listing confirmation are confirmed. Resolve Q04/Q05/Q26: shared budget (recommended) versus per-purpose scope, counted events, day timezone, failed-send policy, recovery, proof timing/freshness, and material revision binding
3. **Rental model:** residential/commercial bifurcation is confirmed, with editable 11-month residential default and lister-specified terms. Do not invent a commercial legal standard. Resolve Q10/Q25 geography, subtypes, unit granularity, entity representatives, and category fields. Management is coordination only; scope/fees remain Q15. Holiday stays are not included
4. **Legal and operation:** operating entity, authority to list/manage, coordination-only authority and scope, agreement templates/execution, jurisdiction-specific verification/registration, fair applicant-review policy, privacy notice and permitted document retention. Obtain qualified review; the app must not make legal guarantees
5. **Money records:** resolve Q16/Q17 rent/deposit/fees, billing dates, proration, partial/overpayment allocation, verification/approval, disputes and externally completed refunds. Coordination only is confirmed: actual rent/deposit collection, custody, refund execution, and owner payout are excluded
6. **Accounts and infrastructure:** dedicated Supabase organization/project/region and quote, WhatsApp sender/provider/template approval and cost, app identifiers, Flutter build signing, Apple/Google developer accounts, privacy/support URLs, data-recovery targets. Optional FCM/APNs push configuration and any map-provider billing/keys require their own approval

Research and local planning can continue while these are pending. Do not provision paid resources, create persistent credentials, connect a WhatsApp sender, change DNS, or publish to stores until separately authorized. The domain easemylease.in is owned, but no DNS configuration or website is assumed. Required store/support/privacy resources and verified deep-link association files, if needed, must be agreed without adding a web app to the scope.

## 2. Build sequence and exit gates

| Stage | Deliverable | Exit evidence |
| --- | --- | --- |
| 1. Foundation | One Flutter/Dart app; shared UI, `go_router`, feature view models and repositories; local Supabase; synthetic fixtures; environment separation; baseline CI | App starts on iOS simulator/Android emulator and physical test devices; formatting, Dart analysis and Flutter tests pass; no secrets in bundle/repo; blank-state screens and error handling |
| 2. Identity and entitlements | WhatsApp Auth hook, quota reservation/idempotency, secure session adapter, profile, invitations, permissions, Free/Pro/Max entitlements | Direct Auth-endpoint bypass test fails safely; 4th daily request cannot dispatch; day rollover/retry tests; permission/role forgery blocked; caps 1/5/25 tested under concurrency |
| 3. Listing marketplace | Owner property entry, photos, quota-aware draft/edit/archive/restore, moderation/reporting, discovery, visits and applications | Independent owner can list; each cap enforced from server; owners isolated; unpublished/private fields hidden; viewing/application happy path plus cancellations |
| 4. Leasing and managed onboarding | Optional management request/agreement, staff assignment, offer/reservation, parties, lease docs, move-in inspection | Owner-managed and staff-managed workflows clearly differentiated; concurrent competing reservations cannot overlap; expired hold released safely; signed tenancy and document access correct |
| 5. Tenancy operations | Rent schedules/dues, evidence review, receipts/allocations, deposit ledger, maintenance and approval workflow | Repeated job/mutation creates no duplicate money record; partial-payment and reversal tests; receipt submission cannot mark itself paid; owner/tenant/staff walkthrough |
| 6. Closure and communication | Renewals/notices, move-out inspections, disputes, settlement records, owner summaries, in-app notifications and approved push | Full lifecycle completes; archive/downgrade does not cancel a lease; unresolved disputes prevent inappropriate closure; denied push permission does not break product |
| 7. Release hardening | Security/privacy review, backup/object-restore exercise, accessibility/device QA, store materials, operational playbooks | All critical tests pass; known limitations recorded; cost and provider readiness verified; release and store publishing explicitly approved |

No fixed completion date is promised before staffing, commercial rules, and provider readiness are known. Paid-provider approvals and store review can block distribution independently of code readiness.

## 3. Keep the repository small

Only planning files exist now. Proposed future layout, to be introduced gradually:

```text
README.md
docs/
  product-plan.md
  architecture-and-data.md
  implementation-roadmap.md
pubspec.yaml           # one Flutter application package
pubspec.lock           # committed, resolved application dependencies
analysis_options.yaml
lib/
  main.dart
  app/                 # app bootstrap, theme, dependency injection, go_router
  core/                # shared UI, safe storage, validation, error handling
  features/            # feature views/view models, repositories and Dart models
android/               # Android platform configuration, no committed signing secrets
ios/                   # iOS platform configuration, no committed signing secrets
test/                  # Dart unit/repository/view-model and Flutter widget tests
integration_test/      # mobile flow tests on native targets
supabase/
  config.toml
  migrations/
  functions/           # Deno/TypeScript Auth hook, commands and notification worker
  tests/               # policies, invariants, transactions
  seed.sql             # fake data only
```

Do not create a workspace monorepo, web/desktop app targets, admin dashboard, extra backend project, placeholder microservices or unused provider integrations. Share code within the single Flutter app until a real second consumer exists. Use Dart pub and commit `pubspec.lock`; pin a tested stable Flutter SDK and compatible package versions when scaffolding. Deno/TypeScript tooling is confined to Supabase Edge Functions, with its own pinned imports/lockfile. Do not copy version numbers from this planning document.

### Native build and test path

- Initialize only Android and iOS targets when implementation is approved. Start with Flutter's SDK tooling, not a separate managed mobile-build framework
- Android release output is a signed app bundle using Flutter's Android build path. iOS archive/IPA generation requires a macOS/Xcode build host, approved signing identity and provisioning. A Linux-only executor cannot complete the iOS release step
- Keep local/test/production Supabase configuration separate. Values compiled with Dart defines are recoverable from the app; only public configuration belongs there
- Use `dart format`, `flutter analyze`, `flutter test`, and Flutter's `integration_test` package for the relevant checks. Native dialogs, permissions, camera/WhatsApp handoffs and push require real-device coverage beyond ordinary widget tests
- Approve the CI/build host and store credentials before release automation. Nothing in this documentation publishes a build or creates credentials

Official references: [Android release](https://docs.flutter.dev/deployment/android), [iOS release](https://docs.flutter.dev/deployment/ios), [Flutter testing](https://docs.flutter.dev/testing/overview), [Integration tests](https://docs.flutter.dev/testing/integration-tests)

## 4. Test plan that must precede real data

### Identity, plan and isolation tests

- Unauthenticated, tenant A, tenant B, owner A, owner B, assigned manager, unassigned manager, administrator and deactivated-account fixtures
- Forged user metadata, arbitrary property IDs, reassigned foreign keys, expired invite, role switch, stale access token after removal, and direct Data API calls
- Concurrent listing creation at 1/5/25 limits; archive/restore; transfer between quota owners; collaborator changes; staff-on-behalf creation; downgrade and entitlement expiry; deleted/recreated-account abuse attempts
- OTP calls through all enabled Auth routes, 3 simultaneous allowed sends versus a rejected 4th, idempotent hook redelivery, midnight boundary, different device clocks, provider failure/timeout, repeated verification failure and account/phone recovery
- Verify canonical person/account association and approved budget across signup/sign-in/listing/recreation; test mixed-purpose final-slot races after Q05. Listing proof must reject wrong actor/phone/purpose/listing/revision, expiry and replay; record remaining identity limitations
- Owner/tenant A cannot list, download, count, search, subscribe to, or infer owner/tenant B's private rows or files
- Missing API grants fail explicitly; deliberate grants do not accidentally grant entire tables/columns; policy changes preserve valid access

### Business and race-condition tests

- Two applications competing for the same unit; reservation expiry racing acceptance; renewal overlapping a new lease; adjacent legal terms accepted; whole-home/room mixing rejected
- Double taps, network timeout after commit, retry from another device, same idempotency key/different payload, and outdated record versions
- Month-end due-day behavior, leap dates, local timezone boundaries, proration, zero/partial/full/overpayment, duplicate receipt proof, duplicate monthly charge generation, reversals and currency mismatch
- Management ends or ownership changes during a tenancy; archived listing with an active lease; tenant invitation declined; occupant removed; disputed move-out deduction
- Shared versus staff-only maintenance updates; owner expense approval; reopened repair; notification destination permission revoked before dispatch

### Mobile, files and recovery tests

- Both native platforms on real devices: login/resend/recovery, app background/foreground, interrupted upload, lost network, screen back/cancel, permission denial, keyboard and safe areas
- Secure native storage with realistic session sizes, refresh rotation, locked-device failures, sign-out, account switch, reinstall and backup restore; no plaintext fallback or previous-user cache leakage
- Flutter route/auth redirects on cold and warm start, duplicate/expired invitation callbacks, return to intended screen, notification taps and permission loss; verify no competing deep-link handler processes the same callback twice
- Photo/document picker cancellation and Android process-death recovery; camera/library permission denial; optional map unavailable or location denied; FCM token refresh and APNs/device delivery on approved test accounts
- Wrong MIME/oversized file, partial upload, malicious document, unapproved public photo, EXIF removal, expired signed URL, revoked access with warm CDN/device caches, live-authorized serving, and orphan cleanup
- Accessibility navigation and large text on key tasks; avoid color-only payment/status indicators
- Restore database and actual file bytes in an isolated environment; verify grants, user access, document links and outstanding jobs after recovery

## 5. CI and delivery discipline

- Run Dart formatting, `flutter analyze`, Dart unit/repository/view-model tests, Flutter widget tests and secret scanning on each change; separately format, lint, typecheck and test Deno/TypeScript Edge Functions
- Rebuild local Supabase from versioned migrations; run SQL/RLS and transaction tests as real client roles, not only as an administrator
- Keep explicit typed Dart models and JSON/API contract tests aligned with the verified schema; fail CI on incompatible response changes. Do not assume a Dart database-type generator exists in the chosen Supabase CLI. If server-side generated TypeScript types are used, verify them separately against schema drift
- Run mobile integration smoke tests on the supported iOS/Android build path; test provider-specific features on approved test accounts before production
- Every schema change includes grants, RLS, constraints, appropriate indexes and migration verification. Use the current Supabase CLI's documented migration commands, not guessed commands or manually invented migration timestamps
- Review changes before promoting to production. Keep migrations backward-compatible with released mobile versions; destructive changes require an explicit migration/recovery plan
- Run security/performance advisors and review findings; passing an advisor does not replace application authorization tests
- A green source check is not an app-store release. Record exactly what was tested, what remains blocked, and the commit/build that was verified

## 6. Release acceptance checklist

- [ ] Listing and OTP interpretations approved; plan prices and provider charges known where applicable
- [ ] Supabase project and approved providers isolated from unrelated products
- [ ] One native app completes owner listing → viewing/application → lease → rent evidence → maintenance → renewal/move-out
- [ ] Self-managed versus EaseMyLease-managed responsibility is visible and truthful
- [ ] Listing caps and 3/day confirmation cap cannot be bypassed through normal client/API routes
- [ ] Private data isolation, upload handling and historical-access tests pass
- [ ] No money-moving functionality, guarantees, legal claims or paid subscription behavior accidentally implied
- [ ] Operator procedures exist for OTP failure, recovery, fraud reports, disputes, quota downgrade, failed jobs and data deletion
- [ ] Recovery exercise covers both database and Storage objects
- [ ] Native device QA, accessibility, store declarations, support/privacy resources and release approval complete

## 7. Later decisions, not hidden scope

Evaluate in-app listing-subscription billing, electronic signing, room/bed inventory, vendor accounts, holiday stays, multilingual content or richer accounting only when the business need and responsibilities are explicit. Rent payment providers, custody, refunds and owner payouts conflict with the confirmed coordination-only boundary and require a new explicit product decision before any future proposal. Each can materially change rules, security, cost and store requirements. None requires adding a web application by default.

