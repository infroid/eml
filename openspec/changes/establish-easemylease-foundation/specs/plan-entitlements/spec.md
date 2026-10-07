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

### Requirement: PLAN-04 Deterministic end-of-period downgrade

All downgrades SHALL take effect at the paid-period end and retain the newest-created N currently non-archived listings permitted by the resulting tier, with excess deactivated and history preserved. There SHALL be no owner-selected retention override. Failed Pro/Max renewal SHALL fall back to Free, retaining one. Editing MUST NOT change creation priority; concurrent mutations MUST use the same quota lock and no unapproved draft may be auto-published.

#### Scenario: Deterministic downgrade
- **WHEN** Max downgrades to Pro at the paid-period end
- **THEN** the five newest-created currently non-archived listings are retained, stable ID resolves creation-time ties, and excess deactivate without deletion or any owner-choice override

#### Scenario: Creation races with downgrade
- **WHEN** a listing creation and scheduled downgrade run concurrently
- **THEN** the final state follows one serialized effective entitlement and never exceeds its counted cap

#### Scenario: Failed renewal falls back to Free
- **WHEN** Pro or Max renewal has failed at the paid-period end
- **THEN** the account transitions to Free, retaining only the newest-created currently non-archived listing and deactivating excess with history; retained draft/unapproved content stays nonpublic

### Requirement: PLAN-05 Configurable monthly and annual offers

Pro/Max SHALL support monthly and annual prices as configuration, with actual amounts/currency/taxes decided before launch. Checkout MUST show the approved payable total and period, not an invented price/discount/trial. Purchase integration and store/provider policy remain G01/G02; absent valid price configuration SHALL disable sale rather than treat it as free.

#### Scenario: Unset price
- **WHEN** an administrator has not configured an approved plan amount
- **THEN** users may view capacity information but cannot buy a guessed/zero-price subscription

#### Scenario: Quoted checkout
- **WHEN** a customer chooses an available period
- **THEN** the purchase uses a versioned price snapshot and clearly displays its total, currency and recurrence

### Requirement: PLAN-06 Consented renewal and cancellation

Pro/Max subscriptions SHALL auto-renew only with recorded customer consent, renewal reminders and easy cancellation. Cancellation MUST prevent future renewal while preserving paid capacity through the current entitlement end. Failed renewal SHALL follow PLAN-04 at paid-period end; provider reconciliation and refund outcomes remain G02 and MUST NOT be invented from a client success screen.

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

### Requirement: PLAN-08 Simple voluntary-cancellation refund policy

Voluntary mid-cycle Pro/Max cancellation SHALL stop future renewal while paid access continues through the paid month/year end. It SHALL NOT automatically produce a prorated refund for unused time. Refunds required by applicable law or the payment provider/app store MUST still be honored through verified, auditable processing. This policy MUST NOT be presented as an absolute no-refund rule.

#### Scenario: Voluntary mid-cycle cancellation
- **WHEN** a customer cancels Pro or Max partway through a paid month or year
- **THEN** access continues until the paid period ends, future renewal stops and no automatic unused-time refund is generated

#### Scenario: Required provider or legal refund
- **WHEN** a refund is required under applicable law or a verified provider/app-store outcome
- **THEN** the no-automatic-proration default does not block it; the required refund and resulting entitlement reconciliation are processed under the approved payment integration with audit evidence
