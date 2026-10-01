## Purpose

Define the proposed residential/commercial rental lifecycle from viewing to closure, with exclusive inventory, explicit contract parties, and coordination-only management.

## ADDED Requirements

### Requirement: LIFE-01 Viewing requests and controlled instructions

The system SHALL record viewing requests, confirmation/reschedule/cancel/completion outcomes, responsible actor, version, and time. Only the applicant and authorized property operator may act within policy. Scheduling, cancellation, availability, and instruction-disclosure rules are BLOCKED BY Q11 and Q12.

#### Scenario: Two actors reschedule the same visit
- **WHEN** the applicant and operator submit conflicting changes using the same version
- **THEN** only the permitted transition commits and the stale command returns the current visit state for review

#### Scenario: Listing is withdrawn before a visit
- **WHEN** an eligible visit's listing becomes unavailable
- **THEN** the affected visit is flagged for the approved cancellation/reschedule process and the applicant receives truthful status
- **AND** unrelated users cannot view private directions or attendees

### Requirement: LIFE-02 Applications and human review

The system SHALL collect only approved applicant information, record purpose/consent and review decisions, and separate applicant-facing explanations from restricted notes. Application approval MUST NOT itself reserve a unit or create a tenancy. Required fields, fees, reviewer authority, and appeal rules are BLOCKED BY Q12, Q19, and Q25.

#### Scenario: Approved application has no inventory hold
- **WHEN** an application is approved
- **THEN** its status changes with reviewer/time/reason while inventory remains unchanged until an authorized offer acceptance

#### Scenario: Another adult's document is requested
- **WHEN** an applicant invites an adult co-party
- **THEN** that person provides their own required consent and private documents through a scoped account flow
- **AND** the first applicant cannot sign, consent, or access sensitive documents on that person's behalf merely by inviting them

#### Scenario: Applicant withdraws while review is pending
- **WHEN** a withdrawal commits before a review decision
- **THEN** the later stale approval fails and no offer or hold is automatically created

### Requirement: LIFE-03 Offers and exclusive allocations

The system SHALL represent blocking reservations and leases in one unit-allocation domain with non-overlapping effective date ranges. Offer acceptance MUST atomically authorize parties, expire eligible stale holds, acquire inventory, create the draft lease/hold, and record the result. Hold duration, acceptance prerequisites, and allocation granularity are BLOCKED BY Q13 and Q25.

#### Scenario: Two applicants accept overlapping offers
- **WHEN** two accepted offers request overlapping dates for the same unit
- **THEN** at most one blocking allocation commits and the other receives an unavailable result without a partial lease

#### Scenario: Expiry races with acceptance
- **WHEN** hold expiry and an acceptance/conversion command compete
- **THEN** a unit-level transaction establishes one valid outcome using server time and the approved execution-stage policy
- **AND** no expired hold is revived implicitly or live lease released by a cleanup job

#### Scenario: Adjacent terms
- **WHEN** one term ends at the exclusive start of the next
- **THEN** half-open allocation ranges allow adjacency without overlap, subject to any separately approved turnover buffer

### Requirement: LIFE-04 Parties, occupants, and commercial representation

The system SHALL distinguish contractual parties, residential occupants, and commercial authorized representatives. Each access grant MUST be scoped and effective-dated; invitation alone MUST NOT create liability. Legal-entity support, guarantors, minor data, and representative evidence are BLOCKED BY Q19 and Q25.

#### Scenario: Commercial entity is proposed as tenant
- **WHEN** a commercial applicant identifies a company as contracting party
- **THEN** activation is blocked until approved entity/representative rules and evidence are satisfied
- **AND** the system does not silently treat an employee's personal account as the company or assume authority to sign

#### Scenario: Occupant has no contractual role
- **WHEN** a person is recorded only as an occupant
- **THEN** the system grants only approved occupant access and does not infer rent liability, signature rights, or access to every party's private data

### Requirement: LIFE-05 Execution evidence and activation

The system SHALL preserve the accepted offer/term version, verified executed-document reference, approver, required handover evidence, and allocation before activating a lease. Uploading a file or checking a box MUST NOT be labeled legal signing. Execution, deposit evidence, and activation prerequisites are BLOCKED BY Q13 and Q21.

#### Scenario: Signed terms differ from current listing
- **WHEN** a lister edits an advertisement after terms were executed
- **THEN** the lease retains its executed category/duration/amount snapshot and changes require an explicit approved amendment workflow

#### Scenario: Missing handover or execution verification
- **WHEN** an actor requests activation without required validated evidence
- **THEN** activation is refused with the missing prerequisites and no occupancy rights or rent jobs begin accidentally

#### Scenario: Duplicate activation
- **WHEN** an authorized activation is retried with the same key
- **THEN** one lease activation, allocation conversion, audit event set, and downstream job trigger exist

### Requirement: LIFE-06 Optional coordination-only service

The system SHALL distinguish listing subscriptions from a separately accepted coordination agreement, scope, dates, responsible operator, and assignments. EaseMyLease MUST NOT collect/hold rent or deposits, execute refunds, or pay owners. Service scope, fees, approvers, and agreement terms are BLOCKED BY Q11, Q15, and Q21.

#### Scenario: Owner subscribes to Max
- **WHEN** a listing quota is upgraded
- **THEN** no coordination agreement, managed badge, spending authority, or guaranteed rent is created

#### Scenario: Self-managed property starts a tenancy
- **WHEN** the verified owner operates an eligible self-managed rental
- **THEN** only owner-authorized workflows are exposed and the UI does not claim EaseMyLease coordinates or guarantees the tenancy

#### Scenario: Coordination is requested
- **WHEN** an owner submits a management request
- **THEN** it remains a request until authority, service area, scope, agreement, and responsible assignment are approved

### Requirement: LIFE-07 Renewal and notice

The system SHALL model renewal as a linked successor term or explicit versioned amendment and recheck allocation conflicts. Notice MUST preserve the actual approved effective date and must not itself close a lease. Notice/renewal windows, withdrawal, early termination, and turnover rules are BLOCKED BY Q14 and Q16.

#### Scenario: Renewal conflicts with a future allocation
- **WHEN** an approved renewal would overlap another blocking allocation
- **THEN** it fails atomically for resolution and does not change the existing executed term

#### Scenario: Tenant requests early departure
- **WHEN** a tenant submits a departure request before contractual end
- **THEN** the app records a request and routes review rather than inventing notice penalties, ending liability, or releasing the unit

### Requirement: LIFE-08 Changes in ownership, representation, or occupants

The system SHALL preserve historical relationships and require reviewed effective-dated changes for ownership, representatives, lease parties, and occupancy. New relationships MUST NOT automatically expose historical identity documents or transfer legal obligations. Detailed authority/access policy is BLOCKED BY Q11, Q14, Q19, and Q25.

#### Scenario: Property ownership changes mid-lease
- **WHEN** an authorized transfer is recorded
- **THEN** the current lease and historical audit remain intact, future access follows explicit grants, and former/new owners do not inherit unrestricted private documents

#### Scenario: Commercial representative leaves the company
- **WHEN** the representative's authority is revoked
- **THEN** their future command/document access is denied and replacement authority follows a verified invitation process without rewriting who executed prior actions

### Requirement: LIFE-09 Move-out, disputes, and inventory release

The system SHALL record notice, move-out inspection, key/access return, unresolved disputes, settlement evidence, and a separate decision to make inventory available again. Lease closure MUST NOT execute a refund or erase history. Closure/dispute/turnover conditions are BLOCKED BY Q14, Q16, and Q17.

#### Scenario: Move-out has a disputed deduction
- **WHEN** inspection findings or proposed deposit deductions are disputed
- **THEN** the dispute remains visible and automatic final settlement is blocked until the approved resolution process completes

#### Scenario: Advertisement is archived during occupancy
- **WHEN** an owner archives an active tenant's listing
- **THEN** the tenancy, allocation, documents, repair access, and financial records remain governed by their own lifecycle
