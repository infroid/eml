## Purpose

Define authenticated identities, purpose-bound WhatsApp confirmation, sessions, and live scoped access for the proposed EaseMyLease mobile application.

## ADDED Requirements

### Requirement: AUTH-01 Verified sign-in and truthful identity

The system SHALL use Supabase Auth as the sign-in/session authority and WhatsApp OTP for sign-in. It MUST NOT equate verified phone possession with verified property ownership, person uniqueness, business representation, or listing confirmation. Production onboarding is BLOCKED BY Q04, Q05, Q10, and Q19.

#### Scenario: Successful sign-in grants identity only
- **WHEN** Supabase Auth accepts a valid unexpired sign-in OTP
- **THEN** the app establishes the resulting session and loads live account permissions
- **AND** no staff role, property authority, entitlement upgrade, or listing-confirmed state is granted merely by sign-in

#### Scenario: Invalid or expired sign-in code
- **WHEN** a code is invalid, expired, consumed, or over the verification-attempt limit
- **THEN** no session is created and the app gives a safe actionable response without disclosing whether another person's account exists

### Requirement: AUTH-02 Server-enforced daily confirmation budget

The system SHALL enforce the confirmed maximum of three WhatsApp OTPs per user per day at every dispatch boundary using an atomic server-side budget. Cross-purpose sharing, identity key, counting event, timezone, and failure treatment are BLOCKED BY Q04 and Q05; the recommendation is one shared budget across sign-in and listing confirmation. Client counters MUST NOT authorize sends.

#### Scenario: Concurrent last-slot requests
- **WHEN** two distinct delivery requests compete for the final allowed slot under the approved budget policy
- **THEN** at most one obtains a durable reservation and can dispatch
- **AND** the other returns a quota response with the server-calculated reset time

#### Scenario: Direct Auth endpoint cannot bypass policy
- **WHEN** a caller bypasses the mobile UI and invokes any enabled Supabase Auth send/resend endpoint directly
- **THEN** the delivery hook applies the same approved budget before dispatch
- **AND** unsupported send routes are disabled rather than exempted

#### Scenario: One delivery retry is not a new allowance
- **WHEN** the same authenticated delivery event is retried after a timeout
- **THEN** it uses its original reservation and known outcome
- **AND** it does not increment usage again or blindly send again if delivery is unknown

#### Scenario: Device time and roles cannot reset usage
- **WHEN** the person changes device time, switches app roles, reinstalls, or uses another device
- **THEN** quota remains based on the server-approved identity and day boundary

### Requirement: AUTH-03 Separate action-bound listing confirmation

The system SHALL require separate WhatsApp confirmation for a listing using a server-issued challenge bound to actor, verified target phone, purpose, listing ID, and material revision. A proof MUST be expiring and single-use, MUST NOT create an Auth session, and MUST NOT confirm a different listing. Trigger, freshness, and reconfirmation policies are BLOCKED BY Q05 and Q26.

#### Scenario: Sign-in code is presented as listing approval
- **WHEN** a caller presents a sign-in OTP or active session as listing-confirmation proof
- **THEN** the listing action is rejected until its own valid action-bound challenge is verified

#### Scenario: Proof is used on changed content or another listing
- **WHEN** the listing ID, accountable lister, purpose, or bound material revision differs from the verified challenge
- **THEN** the action fails without consuming a valid proof for unrelated content and requires a new eligible challenge

#### Scenario: Replay and concurrent consumption
- **WHEN** two commands attempt to consume the same valid listing proof
- **THEN** one business action commits at most once
- **AND** an identical idempotent retry returns that result while a different action is rejected

### Requirement: AUTH-04 Safe delivery and recovery

The system SHALL authenticate delivery hooks, exclude OTPs/secrets from logs, enforce resend and verification-attempt limits, and classify provider outcomes as accepted, failed, or unknown. It MUST NOT silently switch WhatsApp to SMS. Recovery, phone changes, and account merges MUST preserve access and budget safeguards; these routes are BLOCKED BY Q04 and Q05 until independently specified and tested.

#### Scenario: Forged hook or altered body
- **WHEN** hook signature, timestamp, replay, or signed-body verification fails
- **THEN** no quota reservation or provider dispatch occurs and only a sanitized security event is recorded

#### Scenario: Provider timeout leaves outcome unknown
- **WHEN** the provider may have accepted a message but the hook times out
- **THEN** the attempt remains unknown for reconciliation and cannot be automatically retried as a fresh successful dispatch

#### Scenario: Phone change uses a different destination
- **WHEN** an approved phone-change route is used
- **THEN** the trusted actual target phone and approved account/phone budget keys are checked
- **AND** the previous phone, new phone, recovery process, and existing sessions are handled under the approved recovery policy rather than relying on client metadata

### Requirement: AUTH-05 Live scoped authorization

The system SHALL derive authority from active accounts, verified property relationships, live staff memberships/assignments, and explicit lease/application relationships. A selected UI role, user-editable metadata, stale JWT role, or possession of a UUID MUST NOT grant access. Final business authority assignments are BLOCKED BY Q08 and Q11; least-privilege denial remains mandatory.

#### Scenario: Owner requests another owner's records
- **WHEN** an owner supplies an unrelated property, lease, document, or application ID
- **THEN** both row-level reads and server commands deny access without leaking private existence or aggregates

#### Scenario: Staff assignment revoked with an old token
- **WHEN** an administrator revokes a manager's property assignment
- **THEN** subsequent protected reads/commands re-evaluate live authority and fail even if the manager's access token is unexpired

#### Scenario: Tenant and owner in the same account
- **WHEN** a person switches between owner and tenant navigation
- **THEN** the server keeps the union of legitimate relationships but each operation is authorized for its exact target and purpose

### Requirement: AUTH-06 Controlled invitations and privileged changes

The system SHALL make invitations scoped, expiring, revocable, and single-use, with verified-recipient binding and server-owned roles. Staff bootstrap, role grants, ownership verification/transfer, and representative authority MUST use explicit authorized workflows with audit evidence. The detailed approver policy is BLOCKED BY Q11 and Q25.

#### Scenario: Wrong account accepts an invitation
- **WHEN** the authenticated account does not meet the invitation's verified intended-recipient binding
- **THEN** it cannot accept the role or property scope, even if it knows the token

#### Scenario: Concurrent invitation acceptance
- **WHEN** the intended recipient submits acceptance twice
- **THEN** only one membership is created and an idempotent replay returns the same accepted result

#### Scenario: Public signup attempts staff escalation
- **WHEN** signup/profile metadata requests administrator or property-manager status
- **THEN** the system ignores that request for authorization and grants no privileged membership

### Requirement: AUTH-07 Session and privacy lifecycle

The app SHALL store session secrets in tested native secure storage, revalidate authorization after resume, and clear account-specific caches/device bindings on logout or account switch. Suspended/deleting accounts MUST be denied sensitive commands immediately. Production deletion/retention behavior is BLOCKED BY Q19; account deletion MUST NOT silently erase contractual or audit records.

#### Scenario: Secure storage cannot be read
- **WHEN** the OS locks or rejects secure storage
- **THEN** the app shows a recoverable locked/signed-out state and never falls back to plaintext credentials

#### Scenario: Account switch during an upload
- **WHEN** one person signs out and another signs in while a private upload or request is pending
- **THEN** the old operation cannot attach data to the new account and old private views/caches are removed

#### Scenario: Account suspended while token remains valid
- **WHEN** a suspended account calls a protected command with a previously valid token
- **THEN** current account status causes denial regardless of token expiry
