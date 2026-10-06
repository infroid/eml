## Purpose

Define lister/staff availability and external WhatsApp viewing requests without pretending EML controls message sending or final booking confirmation.

## ADDED Requirements

### Requirement: VIEW-01 Operator-owned availability

Self-managed listers SHALL maintain their availability; assigned staff SHALL maintain managed-property calendars. Availability SHALL support weekly recurring windows, date-specific exceptions and adjustable slot duration with a 30-minute default. Changes MUST use current scope/version checks; confirmed booking states are outside this capability.

#### Scenario: Recurring exception
- **WHEN** an operator closes one date within a weekly schedule
- **THEN** that date does not offer slots while unaffected recurring dates remain available

#### Scenario: Wrong operator
- **WHEN** unassigned staff or another lister edits availability
- **THEN** the server denies the change even when the calendar is publicly viewable

### Requirement: VIEW-02 Shared slot selection

Multiple tenants SHALL be able to select the same offered slot for a group viewing. Selection MUST NOT lock inventory, consume exclusive capacity or create a verified booking. Slots SHALL remain offered until the authorized operator removes them or the configured window passes.

#### Scenario: Simultaneous selection
- **WHEN** two tenants choose the same visible time
- **THEN** both may proceed to WhatsApp; neither receives an EML-confirmed reservation

#### Scenario: Slot removed before handoff
- **WHEN** the operator removes a slot while a tenant is choosing it
- **THEN** the app refreshes availability and indicates the stale choice rather than promising attendance

### Requirement: VIEW-03 User-sent WhatsApp handoff

The app SHALL prepare a standard property/time enquiry and open the user's own WhatsApp after verified sign-in. The user sends the message; EML MUST NOT send paid enquiry messages, claim it was sent, or expose in-app confirm/decline/completed booking controls. Discussion and final arrangements occur outside EML.

#### Scenario: WhatsApp opened then cancelled
- **WHEN** a tenant opens WhatsApp but does not send
- **THEN** EML records at most an accurately labelled handoff attempt, never message delivery or confirmed attendance

#### Scenario: WhatsApp unavailable
- **WHEN** the device cannot open WhatsApp
- **THEN** the app shows a recoverable handoff error and does not substitute an unapproved platform message/channel

### Requirement: VIEW-04 Current responsible contact

Self-managed handoffs SHALL route to the lister. Active managed-property handoffs SHALL route to the responsible staff work WhatsApp, with central-admin fallback when unavailable/removed. Contact selection MUST be reauthorized and refreshed at handoff time; private unit instructions MUST NOT be inserted into public links.

#### Scenario: Staff removed
- **WHEN** the assigned staff is unavailable or removed before contact resolution
- **THEN** the verified enquirer receives the approved central fallback rather than a stale staff number

#### Scenario: Service ends
- **WHEN** managed service reaches its paid end without renewal
- **THEN** routing changes through the approved central handover to self-managed responsibility; stale managed links cannot confer access
