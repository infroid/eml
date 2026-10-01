## Purpose

Specify transparent informational rent, deposit, expense, and settlement records under the confirmed coordination-only service, without payment execution or custody.

## ADDED Requirements

### Requirement: FIN-01 Recording-only boundary and exact values

The system SHALL label financial records as obligations or externally reconciled events, use integer minor units with explicit currency, and preserve agreed term versions. It MUST NOT initiate rent/deposit collection, fund custody, transfers, refunds, or owner payouts. Live calculation/display rules are BLOCKED BY Q16 and Q17.

#### Scenario: User opens a rent item
- **WHEN** the app displays a charge or externally recorded receipt
- **THEN** its period, currency, amount, verification state, and source are clear
- **AND** no wording implies EaseMyLease holds the funds or has executed a payment

#### Scenario: Client attempts a money movement action
- **WHEN** a client requests rent debit, deposit collection, refund execution, or owner payout
- **THEN** no such command is available in this coordination-only implementation

### Requirement: FIN-02 Versioned schedules and unique charges

The system SHALL derive approved charges from a versioned lease schedule using explicit property-local dates and a unique original-charge key per lease/kind/period, with schedule-version provenance. It MUST NOT invent proration, due-day fallback, rounding, escalation, fees, taxes, or retroactive amendments. Those rules are BLOCKED BY Q16.

#### Scenario: Monthly job is retried or backfilled
- **WHEN** charge generation runs twice for the same approved schedule and period
- **THEN** exactly one charge exists and both runs resolve to that charge

#### Scenario: Due day does not exist in a month
- **WHEN** a schedule asks for the 31st in a shorter month
- **THEN** generation uses the approved explicit rule or fails safely for configuration review, never an undocumented default

#### Scenario: Schedule changes after posting
- **WHEN** an authorized rent amendment becomes effective
- **THEN** future obligations reference the new version while existing posted charges remain immutable except through explicit corrections

#### Scenario: A second schedule version covers an already charged period
- **WHEN** generation encounters a new schedule version for a period with an existing original charge
- **THEN** it cannot create a second original rent charge and any approved change uses an explicit amendment/correction path

### Requirement: FIN-03 Evidence is not a verified receipt

The system SHALL keep submitted payment evidence unverified until an authorized reconciler records external receipt facts and the evidence/reason used. Client success screens and uploads MUST NOT mark a charge paid. Reconciler authority, required evidence, and separation of duties are BLOCKED BY Q11 and Q17.

#### Scenario: Tenant uploads a screenshot
- **WHEN** a tenant attaches a claimed payment screenshot
- **THEN** the item is shown as submitted/unverified and the balance does not decrease

#### Scenario: Two staff members verify the same evidence
- **WHEN** concurrent commands try to post the same receipt submission
- **THEN** one verified posting is created and the second receives the committed result or a version conflict without double credit

### Requirement: FIN-04 Atomic allocations and immutable corrections

The system SHALL allocate verified receipts transactionally, with currency/lease checks and row locks, so allocations cannot exceed the eligible receipt or approved charge balance. Posted records MUST be corrected through linked reversals/replacements with reason and audit. Credit/overpayment and approval rules are BLOCKED BY Q17.

#### Scenario: Concurrent partial allocations exceed a receipt
- **WHEN** two commands try to allocate the remaining amount of the same receipt
- **THEN** serialized checks permit only a valid total and reject excess without partial posting

#### Scenario: Receipt belongs to another lease or currency
- **WHEN** a caller allocates a receipt against an unrelated or incompatible obligation
- **THEN** authorization and referential/currency checks reject it

#### Scenario: Posted amount is wrong
- **WHEN** an authorized correction is approved
- **THEN** the original remains visible, a linked reversal and any replacement are posted once, and derived balances update together

### Requirement: FIN-05 Separate deposit lifecycle

The system SHALL keep deposit collection records, proposed deductions, approvals, external refund records, and reversals separate from rent allocations. Deductions MUST link to an approved basis and evidence; no automatic forfeiture or rent netting is assumed. Deposit/settlement rules are BLOCKED BY Q16 and Q17.

#### Scenario: Deposit record is entered
- **WHEN** an authorized user records externally received deposit evidence
- **THEN** deposit balance changes only through its approved verification workflow and outstanding rent remains unchanged

#### Scenario: Refund evidence is attached
- **WHEN** an external refund is recorded
- **THEN** the app labels it as a recorded external event and never sends a refund instruction

### Requirement: FIN-06 Disputes and closure safeguards

The system SHALL associate disputes with specific charges, receipts, deductions, or settlement items and preserve their status, evidence, decisions, and actor history. A disputed amount MUST remain visible and cannot be silently omitted from a final statement. Resolution/closure policy is BLOCKED BY Q14 and Q17.

#### Scenario: Dispute is raised before settlement
- **WHEN** a permitted party disputes a proposed deduction
- **THEN** the settlement shows the disputed amount separately and finalization obeys the approved review gate

#### Scenario: Reversal is requested twice
- **WHEN** a correction command is replayed
- **THEN** the existing correction is returned and a second reversal cannot make balances negative accidentally

### Requirement: FIN-07 Honest owner and tenant summaries

The system SHALL derive scoped summaries from posted records and distinguish billed, verified, allocated, disputed, deposit, expense, and externally recorded settlement amounts. A summary MUST NOT imply a payout, guarantee, cash balance held by EaseMyLease, or audited accounting statement. Summary inclusion and export requirements are BLOCKED BY Q17 and Q24.

#### Scenario: Owner has expenses but no settlement evidence
- **WHEN** the owner opens their summary
- **THEN** expenses and receipts are shown in their correct categories without inventing a net payout or marking it paid

#### Scenario: Summary includes another owner's row
- **WHEN** joins or aggregate queries are executed
- **THEN** the same live property/lease access boundaries apply as to detail rows and cross-owner totals remain inaccessible
