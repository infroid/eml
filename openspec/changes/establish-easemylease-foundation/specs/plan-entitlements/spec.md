## Purpose

Define approved listing capacities, atomic enforcement, customer subscription behavior, configurable prices and safe downgrade retention.

## ADDED Requirements

### Requirement: PLAN-01 Account capacities and core parity

Free, Pro and Max SHALL provide the same core features with respective listing caps 1, 5 and 25. Every non-archived listing, including draft, paused, rejected and pending-review content, SHALL count against its accountable lister. Residential/commercial categories and devices MUST share the allowance. The approved search-tier tie-break is a specific exception, not general feature gating.

#### Scenario: Capacity boundary
- **WHEN** an account already has N counted listings under cap N of 1, 5 or 25
- **THEN** another counted listing is refused without partial creation

#### Scenario: Mixed categories
- **WHEN** an account creates residential and commercial listings on two devices
- **THEN** all participate in one allowance; no role/category/device creates an extra quota

### Requirement: PLAN-02 Atomic quota mutations

Create, copy, restore and every operation increasing counted inventory SHALL serialize on the effective account entitlement, validate capacity and commit business/audit/idempotency results atomically. Client plan labels or preflight counts MUST NOT grant capacity. Archiving SHALL free a slot; restoring MUST reacquire one.

#### Scenario: Last-slot race
- **WHEN** two devices create distinct listings with one slot left
- **THEN** at most one new listing commits and the other receives a limit conflict

#### Scenario: Lost response
- **WHEN** a create command is retried with the same actor/key/payload
- **THEN** it returns the committed listing without charging another slot; changed payload under the same key is rejected

### Requirement: PLAN-03 History-preserving disable and restore

Plan disabling and archive actions SHALL preserve listing/review/media history. Re-enabling MUST recheck quota, freshness, moderation and current authority. A retained draft or unapproved listing MUST NOT become public merely because a plan permits capacity. No unapproved shared broker workspace or team allowance SHALL be created.

#### Scenario: Restore at capacity
- **WHEN** a lister restores a disabled/archived listing while full
- **THEN** restoration fails and existing records remain unchanged

#### Scenario: Retained unapproved draft
- **WHEN** a downgrade retention set includes a draft
- **THEN** it occupies its allowed slot but stays unapproved and nonpublic

### Requirement: PLAN-04 End-of-period downgrade selection

Requested paid-plan downgrades SHALL take effect at the paid-period end. The lister may choose retained listings before that time; otherwise retain the most recently created N permitted by the new tier and disable excess without deletion. Editing MUST NOT change creation-order priority. The transaction MUST reconcile simultaneous listing changes under the same quota lock.

#### Scenario: No selection
- **WHEN** a paid period ends with no retained set chosen
- **THEN** the newest-created N are retained, creation-time ties use stable ID order, and excess are disabled with history preserved

#### Scenario: Creation races with downgrade
- **WHEN** a listing creation and scheduled downgrade run concurrently
- **THEN** the final state follows one serialized effective entitlement and never exceeds its counted cap

### Requirement: PLAN-05 Configurable monthly and annual offers

Pro/Max SHALL support monthly and annual prices as configuration, with actual amounts/currency/taxes decided before launch. Checkout MUST show the approved payable total and period, not an invented price/discount/trial. Purchase integration and store/provider policy remain G01/G02; absent valid price configuration SHALL disable sale rather than treat it as free.

#### Scenario: Unset price
- **WHEN** an administrator has not configured an approved plan amount
- **THEN** users may view capacity information but cannot buy a guessed/zero-price subscription

#### Scenario: Quoted checkout
- **WHEN** a customer chooses an available period
- **THEN** the purchase uses a versioned price snapshot and clearly displays its total, currency and recurrence

### Requirement: PLAN-06 Consented renewal and cancellation

Pro/Max subscriptions SHALL auto-renew only with recorded customer consent, renewal reminders and easy cancellation. Cancellation MUST prevent future renewal while preserving paid capacity through the current entitlement end. Provider failure/expiry/refund mapping remains G02 and MUST NOT be invented from a client success screen.

#### Scenario: Cancel renewal
- **WHEN** a paid customer cancels auto-renewal
- **THEN** the cancellation is recorded with provider reconciliation and the current paid entitlement is not removed early

#### Scenario: No consent
- **WHEN** a subscription has no valid recurring authorization
- **THEN** the system cannot initiate an automatic renewal merely because monthly/annual plans exist

### Requirement: PLAN-07 Trusted billing reconciliation

Entitlements SHALL derive from authorized trusted records and verified provider events. Events MUST be authenticated, idempotent and reconciled against authoritative provider state when out of order or ambiguous. The app MUST NOT grant a tier from user metadata, an unsigned callback, or an unverified receipt.

#### Scenario: Duplicate or delayed event
- **WHEN** a paid event is replayed after a newer cancellation/expiry
- **THEN** reconciliation preserves the correct effective entitlement without duplicate extension

#### Scenario: Forged upgrade
- **WHEN** a client writes plan=Max or claims payment succeeded
- **THEN** no entitlement changes without trusted verification
