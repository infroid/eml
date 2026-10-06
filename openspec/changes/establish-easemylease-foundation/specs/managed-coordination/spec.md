## Purpose

Define the approved optional PIN-enabled coordination service, fixed manually quoted fee, prepaid activation and consented monthly renewal lifecycle.

## ADDED Requirements

### Requirement: COORD-01 PIN-enabled optional service

Managed coordination SHALL require an enabled PIN, central-approved service transition and one responsible assigned staff member. Moderation staffing or a paid listing tier MUST NOT automatically enable service. Nationwide listing availability SHALL remain independent from managed-service coverage.

#### Scenario: Staffed but disabled PIN
- **WHEN** a PIN has moderation staff but its coordination switch is off
- **THEN** listings may be reviewed/published but coordination cannot activate

#### Scenario: Paid listing plan
- **WHEN** an account upgrades to Max
- **THEN** no managed badge, staff service or coordination agreement is granted by the plan alone

### Requirement: COORD-02 Manual fixed quotation

EML SHALL be able to manually quote the monthly coordination services, fee and timeline based on location/staff availability, with lister acceptance recorded before work starts. The agreed fee SHALL remain fixed; the build MUST NOT include a fee-change flow. Automated in-app quoting/acceptance MUST NOT be required merely to record an externally obtained approval.

#### Scenario: Quote accepted manually
- **WHEN** central staff record a lister's approved quote and its evidence
- **THEN** the fixed amount/currency/scope/acceptance provenance are preserved as the accepted version

#### Scenario: Change active fee
- **WHEN** an operator attempts to overwrite an agreed monthly fee
- **THEN** the update is rejected; this is not the superseded next-cycle fee-change workflow

### Requirement: COORD-03 Payment and staffing activation gate

Coordination SHALL activate only after confirmed advance payment, accepted quote and responsible staff assignment, with central approval and enabled coverage. Its full monthly paid cycle SHALL begin at activation, not a premature payment timestamp. Provider confirmation and calendar-month edge cases are gated by G02/T03.

#### Scenario: Payment before staff ready
- **WHEN** advance payment is confirmed but no suitable responsible staff is assigned
- **THEN** service remains pending and no paid active cycle silently starts

#### Scenario: Activation retry
- **WHEN** all prerequisites hold and activation is retried with the same key
- **THEN** one activation time, paid cycle and responsible assignment commit

### Requirement: COORD-04 Consented monthly renewal

Coordination SHALL renew monthly only under recorded prior recurring-payment consent, with an upcoming-charge reminder and easy cancellation. Renewals SHALL use the agreed fixed fee. A future payment method/mandate must be approved and verified under G02; product policy MUST NOT be treated as authorization to charge a real user during development.

#### Scenario: Approved renewal
- **WHEN** a recurring cycle is due with valid consent and configured provider
- **THEN** the system initiates at most one renewal under the fixed accepted amount and reconciles its outcome

#### Scenario: Cancelled mandate
- **WHEN** the customer cancels before the next applicable renewal
- **THEN** no future charge is initiated and current paid service continues through its paid end

### Requirement: COORD-05 Paid-period-end cessation and resumption

Cancellation or nonpayment SHALL end active service at the current paid-period end, not delete the listing. Failed renewal SHALL prompt push/in-app payment action. Resumption SHALL require successful payment and staff-availability confirmation. It MUST NOT silently backdate unpaid service, start an invented grace period or claim service is active while payment is unconfirmed.

#### Scenario: Renewal failed
- **WHEN** payment is unconfirmed when the paid period ends
- **THEN** the managed service becomes inactive/paused, its badge and routing are reconciled, and listing/history remain intact

#### Scenario: Later payment
- **WHEN** a lister pays after service paused
- **THEN** resumption waits for staff availability and central transition; a new active cycle is recorded without inventing service during the gap

### Requirement: COORD-06 Service handover and accountable routing

Central admin SHALL control switching into/out of coordination and reassignment. Every managed property SHALL have one responsible staff member. Routing and calendar responsibility MUST change consistently with service status; unavailable staff contact falls back to central admin. Ending paid service MUST preserve listing access/history and provide a traceable handover.

#### Scenario: Reassignment
- **WHEN** central admin changes the responsible staff
- **THEN** one current responsible assignment remains and future handoffs/calendar permissions use the new actor

#### Scenario: End of service
- **WHEN** a cancellation reaches its paid end
- **THEN** the managed badge and service privileges cease while self-managed listing eligibility is evaluated independently

### Requirement: COORD-07 Separate fees and no tenancy custody

The system SHALL distinguish EML listing-plan charges and coordination-service fees from advertised tenant rent/deposit/brokerage amounts. It MUST NOT collect/hold tenant rent or deposits, execute tenant refunds, pay owners, guarantee rent or introduce tenant-ledger workflows under this build. EML fee receipts MUST accurately describe their own service.

#### Scenario: Service receipt
- **WHEN** a confirmed EML coordination fee is displayed
- **THEN** it is labelled as EML's service fee and cannot mark tenant rent or a deposit paid

#### Scenario: Tenant fund action
- **WHEN** a client requests tenant rent collection or owner payout
- **THEN** no such supported command exists in the active scope
