## Purpose

Define the confirmed Free, Pro, and Max listing limits and transactional enforcement without inventing prices, billing arrangements, or downgrade policies.

## ADDED Requirements

### Requirement: PLAN-01 Fixed numerical plan limits

The system SHALL enforce Free = 1, Pro = 5, and Max = 25 as backend listing limits for the approved accountable identity. The identity and counted-state predicate are BLOCKED BY Q04 and Q06. A role switch, collaborator, staff-on-behalf action, or device change MUST NOT produce an independent allowance for the same approved quota owner.

#### Scenario: Boundary values for each tier
- **WHEN** a person has N counted listings under a tier whose cap is N, for N in 1, 5, and 25
- **THEN** another counted listing is refused with the current cap/usage and no partial listing insertion

#### Scenario: Residential and commercial listings share entitlement
- **WHEN** the same quota owner lists both residential and commercial units
- **THEN** both categories participate in the same approved listing allowance rather than silently receiving separate caps

### Requirement: PLAN-02 Atomic slot acquisition and idempotency

Every operation that increases counted listings SHALL lock/reconcile the quota owner and effective entitlement, evaluate the approved predicate, and commit the listing, usage, audit, and idempotency outcome atomically. Client-provided plan labels or preflight checks MUST NOT grant slots. Implementation of the final predicate is BLOCKED BY Q06.

#### Scenario: Two devices create at the last slot
- **WHEN** two authorized commands race for one remaining slot
- **THEN** at most one new counted listing commits and the loser receives a deterministic limit conflict

#### Scenario: Create succeeds but response is lost
- **WHEN** the same actor retries the same operation/key/payload after a timeout
- **THEN** the committed listing ID is returned and no second slot is consumed
- **AND** a changed payload with the same key is rejected

### Requirement: PLAN-03 Restore, transfer, and duplicate safeguards

The system SHALL apply the same enforcement path to restores, copies, primary-lister changes, staff-created listings, and ownership transfers. A transfer MUST lock affected quota owners in a stable order and preserve record history. Archive/duplicate/counting semantics are BLOCKED BY Q06; an archive MUST NOT terminate a lease or release its allocation.

#### Scenario: Restore after capacity filled elsewhere
- **WHEN** an owner attempts to restore a listing that would exceed the current allowance
- **THEN** restoration is denied and the archive/history remains intact

#### Scenario: Transfer targets a full quota owner
- **WHEN** an otherwise authorized transfer would exceed the receiving owner's allowance
- **THEN** the whole transfer fails and the original ownership/quota remain unchanged

### Requirement: PLAN-04 Safe effective plan changes

The system SHALL apply entitlement changes at explicit server times and preserve leases, documents, financial history, and necessary access. Lower-limit timing, grace, retained-set selection, and fallback are BLOCKED BY Q07. It MUST NOT silently delete records, cancel tenancies, or leave unbounded counted inventory after an approved hard-cap change.

#### Scenario: Downgrade with approved retained set
- **WHEN** a lower cap becomes effective under an approved policy
- **THEN** the approved retained advertisements and effective entitlement are applied in one serialized transaction
- **AND** surplus advertising changes do not modify active lease allocations or balances

#### Scenario: Listing creation races with downgrade
- **WHEN** creation and an effective downgrade run concurrently
- **THEN** both use the same quota lock and the final committed state respects the effective policy

### Requirement: PLAN-05 Trusted grants and gated billing

The system SHALL accept plan grants only from authorized auditable administration or a separately approved verified billing source. Paid checkout, price displays, trials, refunds, store purchases, and provider integration are BLOCKED BY Q09, Q21, and Q22. The system MUST NOT treat a mobile success screen or unsigned webhook as proof of purchase.

#### Scenario: Forged upgrade request
- **WHEN** a client writes `plan=Max` or supplies an unverified purchase receipt
- **THEN** no entitlement change occurs

#### Scenario: Approved provider event is replayed or out of order
- **WHEN** a future approved billing integration receives duplicate or stale lifecycle events
- **THEN** it verifies the source and reconciles authoritative effective entitlement once without extending a cancelled plan by replay

#### Scenario: Billing has not been approved
- **WHEN** the app shows account plan information before Q09 is resolved
- **THEN** it may display the current authorized allowance but cannot advertise invented prices or initiate a paid upgrade
