## Purpose

Define central-controlled staff applications, stable GPS-derived PIN assignments, scoped moderation and managed-property responsibility.

## ADDED Requirements

### Requirement: STAFF-01 Self-application and central approval

Prospective EML staff SHALL apply themselves and receive no privileged access until central approval. Initial application PIN SHALL derive from consented GPS-to-PIN mapping, not an applicant-selected preferred PIN. Mapping purpose/retention/provider remain G04/G05; no current user-location access is authorized by this product specification.

#### Scenario: Application submitted
- **WHEN** a person submits a staff application
- **THEN** the account stays an applicant with no staff data access until central approval

#### Scenario: Preferred PIN injection
- **WHEN** an applicant changes a client-supplied PIN without validated mapping or central resolution
- **THEN** the submitted value cannot become an authorized staff assignment

### Requirement: STAFF-02 Mapping exceptions and fixed assignment

Unavailable/inaccurate GPS-to-PIN results SHALL go to central manual resolution, with staff access pending. After approval, the assigned PIN SHALL stay fixed until central-admin reassignment. Travel, device location changes or reopening the app MUST NOT automatically change permissions or require continuous tracking.

#### Scenario: GPS denied or inaccurate
- **WHEN** a staff application cannot obtain reliable mapping
- **THEN** central review resolves the application and no interim PIN privileges are granted

#### Scenario: Staff travels
- **WHEN** approved staff uses the app from a different PIN
- **THEN** the approved assignment remains unchanged; live GPS does not expand scope

### Requirement: STAFF-03 One PIN per staff with central oversight

Each regular staff member SHALL have one current assigned PIN; multiple staff may serve one PIN. Central admins SHALL have authorized cross-PIN visibility and reassignment capability. Regular staff reads/commands MUST stay within their live PIN plus any required property responsibility, regardless of app used.

#### Scenario: Cross-PIN attempt
- **WHEN** staff assigned to PIN A requests a private listing or task in PIN B
- **THEN** server/RLS denies it despite a valid token or guessed ID

#### Scenario: Reassign PIN
- **WHEN** central admin approves reassignment from A to B
- **THEN** the change removes A privileges and grants B scope atomically, reconciles existing property responsibilities, and leaves no accidental dual assignment or cross-PIN orphan access

### Requirement: STAFF-04 Moderation fallback

Assigned PIN staff SHALL review listings within their permitted scope. Central staff SHALL handle moderation for PINs without assigned staff, preserving nationwide listing access. Reviewers MUST see exact proposed/approved revisions and only evidence necessary for their review purpose.

#### Scenario: Unstaffed PIN submission
- **WHEN** a complete listing is submitted in a PIN with no staff
- **THEN** it enters the central review queue rather than being blocked from nationwide listing

#### Scenario: Private recovery evidence
- **WHEN** a normal moderator opens a listing review
- **THEN** unrelated government ID/police recovery documents are not available through that review

### Requirement: STAFF-05 Independent coverage and responsibility

Central admin SHALL maintain a separate coordination-enabled flag per PIN and designate one responsible staff member per managed property. A staff assignment alone MUST NOT enable local service. Responsible staff SHALL maintain the managed viewing calendar; the central contact is used when the assigned work contact is unavailable.

#### Scenario: Disable future coverage
- **WHEN** central admin turns off a PIN's coordination eligibility
- **THEN** new activation is prevented and existing paid-service obligations are flagged for controlled handover, not silently erased

#### Scenario: Unassigned colleague
- **WHEN** another same-PIN staff member attempts a responsibility-only calendar action
- **THEN** the configured responsibility policy denies it unless central assignment authorizes that actor

### Requirement: STAFF-06 Audited privileged administration

Staff approval, PIN/property assignment, coverage changes and recovery decisions SHALL be authorized and audited. The app MUST NOT let a user self-grant roles or edit trusted work contacts/assignment fields outside allowed commands. Revocation SHALL be enforced on current server reads/actions as a security requirement, not a claim that the owner approved actual account changes.

#### Scenario: Self promotion
- **WHEN** an applicant writes administrator into profile metadata
- **THEN** no privilege changes and the attempted protected write is denied

#### Scenario: Revocation
- **WHEN** central admin removes staff authority
- **THEN** new protected reads/commands fail and queued private notifications recheck recipient eligibility
