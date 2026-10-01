## Purpose

Define one dependable Flutter mobile experience and the security, observability, testing, release, and recovery gates required to operate it safely.

## ADDED Requirements

### Requirement: MOB-01 One role-aware Flutter application

The product SHALL use Flutter/Dart for one iOS/Android app with reusable role-aware property, tenancy, document, request, and account views. Routing MUST preserve a valid intended destination through sign-in and recheck server permission. It MUST NOT add a web app, admin website, or independent custom backend service under this change. Optional experiences are BLOCKED BY Q24.

#### Scenario: Deep link opens a protected document
- **WHEN** a signed-out user opens a supported app link
- **THEN** sign-in is requested, the safe destination is preserved, and current document authority is checked before rendering

#### Scenario: Duplicate or expired invitation link
- **WHEN** the same invitation opens from a cold/warm start or after expiry
- **THEN** one link coordinator prevents duplicate acceptance and the app shows the current accepted/expired state without navigation loops

### Requirement: MOB-02 Accessible and complete screen states

Every core screen SHALL support loading, empty, content, retryable error, offline/stale, permission-lost, and pending-command states as applicable. Forms MUST retain safe input, identify errors accessibly, support text scaling/screen readers, and use adequate platform touch targets/contrast. Phone OTP entry MUST permit paste and accessible correction without logging the code.

#### Scenario: Large text and screen reader
- **WHEN** the user enables large text and VoiceOver/TalkBack
- **THEN** core authentication, listing, application, approval, and maintenance journeys remain operable without clipped required controls or unlabeled actions

#### Scenario: Picker cancellation or interrupted navigation
- **WHEN** a user cancels a picker, presses Back/Cancel, or resumes after app termination
- **THEN** the app returns to a coherent screen, retains permitted drafts, and does not falsely report a successful upload or command

### Requirement: MOB-03 Offline honesty and safe retries

The app SHALL cache only approved low-sensitivity reads and label last refresh time. Reservations, approvals, verification, lease activation, financial posting, and permission changes MUST require authoritative online acknowledgment. Retrying an uncertain command MUST reuse its idempotency key; an offline queue MUST NOT silently commit consequential actions later.

#### Scenario: Network lost after lease activation request
- **WHEN** the response is lost after submission
- **THEN** the UI shows an unknown/pending outcome, queries/retries the original command, and displays the authoritative result without a second activation

#### Scenario: Cached permission becomes invalid
- **WHEN** the app resumes with a cached staff screen after revocation
- **THEN** refreshing fails safely, cached sensitive content is cleared, and unauthorized controls disappear

### Requirement: MOB-04 Reliable private notifications

The system SHALL make the authorized in-app inbox the durable notification source and treat optional push as best-effort. Delivery MUST recheck recipient eligibility, use generic lock-screen text, and avoid duplicate business notifications. External channels, preferences, and contact sharing are BLOCKED BY Q20, Q22, and Q24.

#### Scenario: Push delivery fails
- **WHEN** the provider rejects or loses a push
- **THEN** the committed business event and in-app notification remain correct and the user can discover them on refresh

#### Scenario: Recipient loses access before dispatch
- **WHEN** a pending notification is processed after a relationship is revoked
- **THEN** confidential delivery is suppressed and a tap on any old notification rechecks access

### Requirement: MOB-05 Auditable atomic commands and jobs

Consequential commands SHALL commit the business change, audit event, idempotency result, and required outbox event together. Jobs MUST have unique business keys, bounded retries, and visible dead-letter/reconciliation states. Audit records MUST identify actor/source, operation, scope, timestamp, reason, and safe before/after reference without secrets or private document contents.

#### Scenario: Transaction fails while writing audit
- **WHEN** a required audit/outbox/idempotency write fails
- **THEN** the business transaction rolls back rather than leaving an unaudited partial mutation

#### Scenario: Worker crashes after provider acceptance
- **WHEN** a notification worker restarts after an uncertain provider outcome
- **THEN** it reconciles or uses the provider-supported idempotency strategy and does not recreate the underlying business event

### Requirement: MOB-06 Defense-in-depth data boundaries

The backend SHALL apply explicit database grants plus RLS, safe views, protected command execution, and private Storage policies. Mobile builds MUST contain no service-role/provider secret. User-editable metadata MUST NOT authorize access. Logs/analytics MUST exclude OTPs, tokens, full phone numbers, signed document URLs, and unnecessary personal data.

#### Scenario: Direct Data API bypass attempt
- **WHEN** an authenticated caller avoids the app and invokes tables, RPCs, views, or Storage directly
- **THEN** they cannot bypass row scope, change protected columns, invoke service-only functions, or obtain private data

#### Scenario: Secret is included in a build or log
- **WHEN** automated scans detect a forbidden key/token or sensitive payload
- **THEN** the release gate fails and the incident/rotation process is used where exposure occurred

### Requirement: MOB-07 Executable acceptance and regression tests

Implementation SHALL include unit, widget, database/RLS, Edge contract, concurrency, and iOS/Android integration tests tracing these requirements. Tests MUST cover cross-role denial and interrupted/repeated flows, not only happy paths. Device matrix, performance targets, and pilot scale are BLOCKED BY Q23; missing tests cannot be represented as passed.

#### Scenario: Listing cap test uses simultaneous requests
- **WHEN** the quota test runs under real concurrent database transactions
- **THEN** the final persisted count respects the approved cap and retry results are consistent

#### Scenario: New release changes a workflow
- **WHEN** a release candidate is built
- **THEN** all affected requirement scenarios and negative permission tests run against that exact revision, with passed/failed/not-run evidence recorded

### Requirement: MOB-08 Gated release and isolated environments

The system SHALL develop with synthetic local data, pin tested dependencies/SDKs, and use separately approved EaseMyLease environments. The unrelated MFC project MUST NOT be accessed or modified. Provisioning, persistent credentials, paid providers, domain changes, app signing/store publication, and real-user rollout remain BLOCKED BY Q10, Q19, and Q21–Q23 plus explicit operational approval.

#### Scenario: Configuration points to another project
- **WHEN** a migration or deployment target is not the approved EaseMyLease environment
- **THEN** preflight fails before reading/writing application data or applying migrations

#### Scenario: Business question remains unanswered
- **WHEN** a release includes behavior with an unresolved blocking question
- **THEN** that behavior remains disabled and the release is blocked if it is required for the advertised journey

### Requirement: MOB-09 Observable and recoverable operation

The system SHALL monitor sanitized command failure rates, quota/provider outcomes, job lag, reconciliation needs, and audit coverage, with named incident ownership. Backup/restore MUST cover both database records and Storage objects with verified integrity. Capacity, retention, RPO/RTO, support coverage, and alert thresholds are BLOCKED BY Q19, Q22, and Q23.

#### Scenario: Database restores but a document object is missing
- **WHEN** a recovery drill finds a metadata reference without matching object bytes
- **THEN** recovery fails its completeness check and the missing-object procedure is exercised rather than declaring success

#### Scenario: OTP provider outage
- **WHEN** dispatch errors exceed the approved alert policy
- **THEN** operations can inspect sanitized outcomes, stop unsafe retries, and communicate truthful availability without exposing OTPs or disabling the quota safeguard
