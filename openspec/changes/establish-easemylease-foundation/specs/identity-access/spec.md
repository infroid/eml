## Purpose

Define passkey-based identity, bounded WhatsApp setup verification, exceptional recovery and live authorization for both EaseMyLease mobile apps.

## ADDED Requirements

### Requirement: AUTH-01 Social-first setup and passkey policy

The system SHALL require Google/Apple authentication before phone entry and WhatsApp setup OTP. Returning users SHALL be able to sign in with Google, Apple or an enrolled passkey. Supabase Auth remains identity/session authority. Listing and other specified sensitive actions SHALL still require fresh passkey proof; ordinary social sign-in MUST NOT substitute. Routine returning sign-in MUST NOT send an OTP.

#### Scenario: Provider authentication before phone entry
- **WHEN** a person starts signup or new-device setup without a verified Google/Apple session
- **THEN** phone-entry/setup-send functionality is unavailable until provider authentication establishes the current EML account; a client provider flag is insufficient

#### Scenario: Register after phone verification
- **WHEN** a provider-authenticated account completes its authorized phone verification
- **THEN** passkey enrollment stays on that account; the phone flow cannot create or switch to a separate phone-only account

#### Scenario: Existing passkey path
- **WHEN** an enrolled user uses the previously approved passkey authentication path
- **THEN** the app permits passkey sign-in without a routine OTP; listing/sensitive actions still require their fresh action-bound proof

#### Scenario: Returning social sign-in
- **WHEN** a returning user signs in with their verified linked Google or Apple identity
- **THEN** the same EML account is restored without routine OTP, while listing/sensitive-action commands still require fresh passkey proof and incomplete setup is not silently completed

### Requirement: AUTH-02 Atomic account-and-phone inclusive budget

The system SHALL enforce at most three new WhatsApp setup OTP attempts per EML account AND per normalized phone per Asia/Kolkata day. Signup/new-device attempts share both counters. Accepted attempts SHALL consume both budgets before dispatch, including failed and unknown sends, with no failure refund. Every enabled route MUST enforce both limits; a retry of the same immutable intent MUST NOT count twice or cause an extra send.

#### Scenario: Concurrent final slot
- **WHEN** two distinct setup intents compete for the last account or phone allowance
- **THEN** a transaction locks both budgets and admits at most one; if either is full, neither budget partially increments and no send occurs

#### Scenario: Failure is included
- **WHEN** an accepted OTP intent fails before or during provider delivery, or its outcome is unknown
- **THEN** both consumed slots remain spent until the approved day reset; a newly requested resend consumes a new slot

#### Scenario: Phone and provider switching
- **WHEN** one account changes target phones or uses another linked Google/Apple identity, or several accounts target one phone
- **THEN** the same canonical account budget or shared target-phone budget still applies; neither change creates extra allowance

#### Scenario: Daily rollover and replay
- **WHEN** an old immutable intent is retried after timeout or day rollover
- **THEN** it returns/reconciles its original budget reservation and outcome without a second count or additional delivery; only a genuinely new admitted intent uses the current day

#### Scenario: Direct endpoint bypass
- **WHEN** a caller invokes an Auth send/update/resend endpoint outside the app
- **THEN** server-side account, provider-setup, intent and dual-budget checks still apply; unsupported routes fail closed

#### Scenario: Enclosing Auth operation rolls back
- **WHEN** an admitted phone-update/setup attempt fails or its Auth transaction rolls back after the delivery hook reserved the budgets
- **THEN** the independently committed account and phone debits remain consumed, even if no delivery succeeded; retry cannot restore the allowance or trigger an extra send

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
- **THEN** the attempt remains unknown for reconciliation, with both account and phone slots consumed and no free retry/send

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

### Requirement: AUTH-09 Stable identity and same-account phone binding

Provider identities and phone setup SHALL resolve to a server-owned EML account identity; client IDs/emails/metadata MUST NOT choose the quota owner. Verified provider linking MUST preserve account usage and data. Distinct users MUST NOT be merged solely on a typed phone or unverified email. Linking/recovery/account recreation MUST NOT reset known account/phone usage or expose another account's private phone data.

#### Scenario: Different provider credential
- **WHEN** an account signs in through another verified linked provider identity
- **THEN** it retains the same EML account, quota usage, listings and setup state; an unlinked distinct identity requires the tested ownership/linking route instead of an automatic data merge

#### Scenario: Phone already bound elsewhere
- **WHEN** a signed-in account supplies a phone associated with another account
- **THEN** the system follows its controlled linking/recovery process with generic safe responses, never revealing the other account or attaching its data merely because the number was typed

#### Scenario: Session changes during verification
- **WHEN** the authenticated account changes between OTP request and completion
- **THEN** verification cannot attach the phone or passkey enrollment to the replacement session/account
