## Purpose

Define the two Flutter applications and shared secure platform contracts, private evidence handling, reliable operations and release acceptance.

## ADDED Requirements

### Requirement: MOB-01 Two Flutter apps and one application backend

The product SHALL provide separate customer/lister and EML staff/admin Flutter/Dart apps for iOS/Android, sharing reusable code and Supabase Auth/Postgres/private Storage/Edge Functions. It MUST NOT add a web/admin website or independent backend. English SHALL be the UI launch language; user-entered text MUST NOT be restricted further by inference.

#### Scenario: Staff app install
- **WHEN** an ordinary customer installs the staff app
- **THEN** the binary grants no staff authority; server-approved scope is still required

#### Scenario: Shared account
- **WHEN** a lister also searches as a tenant
- **THEN** the customer app supports both roles without a second subscription identity

### Requirement: MOB-02 Accessible complete mobile states

Core screens SHALL expose loading, empty, offline/stale, error, permission-lost and pending states as applicable. They MUST support accessible labels/focus, large text, adequate touch targets/contrast, safe form preservation and cancellation. Passkey cancellation, OTP paste, picker interruption and permission denial MUST never display false success.

#### Scenario: Assistive technology
- **WHEN** the user enables VoiceOver/TalkBack and large text
- **THEN** core signup, listing, review, quote/status and handoff flows remain operable with all required controls accessible

#### Scenario: Interrupted flow
- **WHEN** a picker/passkey prompt is cancelled or the app backgrounds
- **THEN** the app returns to a coherent state and preserves only permitted nonsensitive drafts

### Requirement: MOB-03 Online authoritative mutations

Consequential publication, role, recovery, entitlement and service commands SHALL require authoritative online acknowledgment. Low-sensitivity cached reads MUST show stale/refresh information. Unknown outcomes MUST retry/query the original idempotency key; offline queues MUST NOT silently execute approvals, renewals or service activation later.

#### Scenario: Lost command response
- **WHEN** the network drops after a service activation or publication request
- **THEN** the app shows pending/unknown and resolves the original result without issuing a second action

#### Scenario: Permission lost
- **WHEN** a cached staff view resumes after reassignment
- **THEN** refresh rechecks scope, clears unauthorized private content and removes forbidden controls

### Requirement: MOB-04 Push and in-app operational updates

Operational updates SHALL be visible in an authorized in-app inbox with best-effort push. Platform-sent WhatsApp SHALL be OTP-only. Notification delivery MUST recheck recipient scope, avoid sensitive lock-screen details and deduplicate events. Saved-search matching alerts MUST NOT be introduced.

#### Scenario: Push fails
- **WHEN** push is denied or provider delivery fails
- **THEN** the durable in-app status remains available and the underlying transaction is not rolled back

#### Scenario: Recipient revoked
- **WHEN** a queued update targets a removed staff member
- **THEN** private delivery is suppressed and old notification taps reauthorize the destination

### Requirement: MOB-05 Private evidence and file lifecycle

Government ID, property registration, police/alternative recovery documents and reviewer-requested authority proof SHALL use private typed associations and purpose-restricted access. Uploads MUST be validated/quarantined and never added to public media. Live collection is gated by G03/G04; document possession/path knowledge MUST NOT authorize access.

#### Scenario: Guessed path
- **WHEN** a user or normal moderator guesses another recovery document object key
- **THEN** Storage and serving authorization deny access

#### Scenario: Partial evidence upload
- **WHEN** an upload fails before validation/finalization
- **THEN** no usable evidence is exposed and the case stays incomplete without a false recovery approval

### Requirement: MOB-06 Security, retention and revocation

The backend SHALL apply explicit grants/RLS, safe views, restricted RPCs and private Storage. Revocation-sensitive files MUST use live-authorized serving with tested cache behavior; bearer-link expiry alone is insufficient. No secrets/OTPs/document contents may appear in app builds/logs. Retention/deletion/export remain G04; downloaded copies cannot be recalled.

#### Scenario: Direct API bypass
- **WHEN** a caller avoids either app and accesses tables/views/RPCs/Storage
- **THEN** the same row, column, function and purpose restrictions hold

#### Scenario: Warm-cache revoked grant
- **WHEN** a document grant is revoked after prior access
- **THEN** new access under the tested serving path is denied without claiming already downloaded copies are recoverable

### Requirement: MOB-07 Atomic audit and retryable jobs

Consequential transactions SHALL commit their business state, audit, idempotency result and required outbox event together. Jobs MUST have stable business keys, bounded retries and reconciliation/dead-letter states. External provider uncertainty MUST NOT duplicate charges, sends, grants or activation.

#### Scenario: Audit write failure
- **WHEN** a required audit/idempotency/outbox write fails
- **THEN** the associated business mutation rolls back

#### Scenario: Worker retry
- **WHEN** a worker restarts after uncertain provider acceptance
- **THEN** it reconciles the original correlation/business key rather than assuming failure and creating a duplicate side effect

### Requirement: MOB-08 Tested gated release and isolation

Implementation SHALL include requirement-linked unit/widget/RLS/contract/concurrency/iOS/Android tests and exact-revision evidence. Local synthetic data SHALL precede approved dedicated EaseMyLease environments. MFC MUST remain untouched. Paid providers, credentials, live data, domain/store publishing and production release are gated by G01–G07 and explicit operational approval.

#### Scenario: Wrong target
- **WHEN** deployment preflight identifies an unapproved project including MFC
- **THEN** it stops before reading/mutating application data or applying schema changes

#### Scenario: Unresolved release gate
- **WHEN** a required capability depends on unresolved policy/provider/security evidence
- **THEN** the affected live feature stays disabled and no advertised journey is called ready

### Requirement: MOB-09 Recoverable observable operations

The platform SHALL monitor sanitized auth/provider failures, queue lag, payment uncertainty, access denials and audit coverage. Recovery MUST verify both database records and Storage bytes, with approved incident ownership, capacity and RPO/RTO targets under G07. Structural OpenSpec validation MUST NOT be described as application tests.

#### Scenario: Missing restored file
- **WHEN** database recovery succeeds but a referenced private object is missing
- **THEN** the recovery drill fails completeness rather than reporting a complete restore

#### Scenario: Provider outage
- **WHEN** OTP or payment processing becomes uncertain
- **THEN** operations can inspect sanitized outcomes, stop unsafe retries and show truthful pending/service states
