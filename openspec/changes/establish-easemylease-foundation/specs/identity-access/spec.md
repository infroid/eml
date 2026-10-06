## Purpose

Define passkey-based identity, bounded WhatsApp setup verification, exceptional recovery and live authorization for both EaseMyLease mobile apps.

## ADDED Requirements

### Requirement: AUTH-01 Passkey-first account lifecycle

The system SHALL use Supabase Auth for identity/session authority and passkeys for routine sign-in and listing confirmation. WhatsApp OTP SHALL be limited to signup and new-device passkey setup. A verified phone MUST NOT imply property ownership or staff authority. OS biometric or PIN/passcode verification is accepted; production is gated by T01/T02.

#### Scenario: Register after phone verification
- **WHEN** a signup/setup phone OTP succeeds
- **THEN** the same account proceeds to passkey enrollment; unfinished enrollment is clearly incomplete and cannot impersonate a completed listing confirmation

#### Scenario: Routine sign-in
- **WHEN** an enrolled user signs in
- **THEN** the native passkey flow is used without sending a routine OTP; cancelled/failed ceremonies create no success state

### Requirement: AUTH-02 Atomic per-phone setup OTP budget

The system SHALL enforce one shared maximum of three WhatsApp OTPs per normalized phone number per Asia/Kolkata calendar day across signup/new-device setup. Enforcement MUST occur before delivery on every enabled route, including direct Auth calls. Failure-count semantics remain G06; device clock, reinstall or account recreation MUST NOT reset the phone budget.

#### Scenario: Concurrent final slot
- **WHEN** two distinct setup sends compete for the last daily slot
- **THEN** at most one reserves permission to dispatch; the other receives remaining allowance and server reset time

#### Scenario: Daily rollover and replay
- **WHEN** the same delivery event is retried across a timeout or the phone uses another account/device
- **THEN** the original reservation/outcome is reused; only the approved server day transition opens a new budget

#### Scenario: Direct endpoint bypass
- **WHEN** a caller invokes an enabled Auth send endpoint outside the app
- **THEN** the same signed-hook quota/purpose checks apply; unsupported routes remain disabled

### Requirement: AUTH-03 Fresh action-bound passkey proof

Listing confirmation SHALL require a fresh backend-verified passkey assertion bound to account, purpose, listing ID and relevant revision. Proofs MUST expire, be single-use, and require signed user verification. Existing sessions, local biometric booleans and client success flags MUST NOT substitute. Native/backend proof enforcement is gated by T01.

#### Scenario: Wrong account or revision
- **WHEN** a valid assertion is submitted for another account, listing, action or changed bound revision
- **THEN** the command fails without confirming the target listing

#### Scenario: Replay and missing verification
- **WHEN** a proof is reused or an otherwise valid assertion lacks required signed user verification
- **THEN** a different action is denied; an identical committed idempotent retry may return its existing result only after current access checks

### Requirement: AUTH-04 Safe setup delivery and new-device enrollment

The system SHALL authenticate delivery hooks, keep OTPs out of storage/logs, limit resends/verification attempts and track accepted/failed/unknown delivery. New-device setup MUST recover the existing account and enroll an approved passkey rather than create duplicate identity/quota. It MUST NOT silently fall back to SMS or blindly resend an unknown provider outcome.

#### Scenario: Provider timeout
- **WHEN** a provider may have accepted a setup message but the response is lost
- **THEN** the attempt remains unknown for reconciliation, with its durable reservation retained according to G06

#### Scenario: Another phone setup
- **WHEN** a user with access to their registered phone sets up a new device
- **THEN** approved phone verification authorizes setup on the existing account, preserving listings and entitlements

### Requirement: AUTH-05 Live account and scope checks

Both apps SHALL authorize from live account status, approved staff/PIN/property assignments and exact lister relationships. App identity, selected role, user-editable metadata, stale JWT claims or a UUID MUST NOT grant authority. One account may act as tenant/lister; broker/business shared staff workspaces and team billing MUST NOT be introduced.

#### Scenario: Cross-account request
- **WHEN** a lister supplies another account's draft or private evidence ID
- **THEN** reads and commands deny access without leaking private data or aggregate counts

#### Scenario: Revoked staff token
- **WHEN** staff access or a PIN/property assignment is revoked while its token is valid
- **THEN** new protected reads/commands fail according to current scope, including direct API calls

### Requirement: AUTH-06 Central exceptional recovery evidence

When all passkeys and the original phone are inaccessible, exceptional recovery SHALL require central-admin review. Tenants MUST provide government ID; listers MUST additionally provide property registration documents. These are recovery requirements, not routine listing prerequisites. Evidence MUST be matched to existing account context; document possession alone MUST NOT automatically transfer access.

#### Scenario: Tenant recovery
- **WHEN** a tenant without a listed property requests exceptional recovery
- **THEN** government ID is required without imposing a property-document requirement; central admin records the reviewed decision

#### Scenario: Lister recovery
- **WHEN** a lister requests exceptional recovery
- **THEN** government ID and property registration document are required and checked against the existing account/property relationship before any approval

### Requirement: AUTH-07 Incident-specific recovery documentation

Actual loss/theft of a phone or SIM SHALL require appropriate police documentation, such as a loss report or FIR as applicable, under EML policy. Deactivated/reassigned numbers SHALL permit central-admin alternative evidence. UI and records MUST NOT claim a universal Indian-law FIR mandate. Secure collection/retention and review procedure remain gated by G03/G04/T02.

#### Scenario: Lost or stolen device
- **WHEN** the recovery reason is actual phone/SIM loss or theft
- **THEN** the case requests the applicable police documentation and does not treat the report alone as proof of account ownership

#### Scenario: Deactivated or reassigned number
- **WHEN** the old number is inaccessible without a loss/theft incident
- **THEN** central admin uses the approved alternative-evidence route; mandatory tenant/lister identity evidence remains applicable

### Requirement: AUTH-08 Secure sessions and recovery completion

The apps SHALL use tested native secure session storage, clear private account caches/device bindings on logout or switch, and deny suspended accounts. Approved recovery MUST verify replacement contact/setup, revoke compromised access under a tested policy, enroll the replacement passkey and audit the decision. Recovery security details remain T02; plaintext fallback is forbidden.

#### Scenario: Storage locked
- **WHEN** native secure storage is unavailable or locked
- **THEN** the app presents a recoverable state and never writes credentials to plaintext storage

#### Scenario: Account changes during upload
- **WHEN** one user logs out while an evidence upload is pending and another signs in
- **THEN** the old upload cannot attach to the new account and no previous private content remains visible
