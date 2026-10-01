# Establish the EaseMyLease mobile product foundation

## Why

EaseMyLease has four planning documents but no implemented application or agreed business-rule baseline. Turning those recommendations directly into code would accidentally decide rental scope, money movement, subscription policies, and identity rules for the business. This change gives the owner an implementable, reviewable specification and a short, stable-ID decision register before implementation begins.

This is a **proposed, unimplemented greenfield change**. It does not claim that the capabilities below already exist. Existing planning documents are context, not approval of their assumptions. Publishing this change does not approve the unanswered decisions or authorize infrastructure, paid services, credentials, app-store submission, or live customer data.

## What Changes

- Specify one Flutter/Dart application for iOS and Android using Supabase Auth, Postgres, private Storage, and small Edge Functions; no web/admin application or independent backend service
- Model outside-owner listings, safe discovery, moderation, and Free/Pro/Max entitlements with confirmed numerical limits of 1/5/25
- Specify WhatsApp confirmation with the confirmed maximum of 3 per user per day for both sign-in and listing confirmation, while blocking unresolved cross-purpose budget, identity, day-boundary, and failure semantics
- Describe identity, sessions, scoped owner/tenant/staff access, and safe revocation
- Specify viewings, applications, inventory reservations, leases, occupants, and optional professional management without inventing the operating model or legal promises
- Specify rent/deposit records and reconciliation under the confirmed coordination-only boundary; exclude payment collection, custody, refund execution, and owner payouts
- Define maintenance, inspections, private documents, notifications, mobile failure states, auditability, testing, release, and recovery gates
- Add transaction, data, access, and test contracts plus targeted business questions with recommendations, affected requirements, and blocking impact

## Capabilities

### New Capabilities

- `identity-access`: Account identity, WhatsApp confirmation, session lifecycle, invitations, live memberships, and property-scoped authorization
- `listings-discovery`: Property/unit ownership, listing lifecycle, public projections, media, moderation, viewings entry points, and search
- `plan-entitlements`: The 1/5/25 limits, atomic slot enforcement, trusted plan changes, and downgrade safeguards
- `rental-lifecycle`: Viewings, applications, offers, inventory holds, lease execution records, occupancy, renewal, move-out, and managed-service separation
- `financial-records`: Rent schedules, charges, external-payment evidence, immutable postings, deposit records, disputes, and transparent summaries
- `property-operations`: Maintenance, cost approval, inspections, document handling, and operational handovers
- `mobile-platform`: Flutter navigation and accessibility, offline/error behavior, notifications, audit, security, jobs, tests, release, and operations

### Modified Capabilities

None. The repository has no implemented OpenSpec capability baseline.

## Impact

The proposed implementation would add Flutter application code and local Supabase migrations/functions/tests to this repository in later implementation work. This documentation change itself adds no app code or backend resources. Its contracts affect all future database schemas, RLS policies, Storage access rules, mobile repositories, user-visible language, and release acceptance tests.

### Confirmed boundary

1. Flutter + Dart; iOS and Android only
2. Supabase for the application backend; small Edge Functions may use its supported server runtime
3. Outside owners may list residential and commercial properties in clearly separate flows; residential duration defaults to an editable 11 calendar months; commercial duration is specified by the lister
4. Free 1, Pro 5, Max 25 listing limits
5. WhatsApp OTP for both sign-in and listing confirmation: maximum 3 per user per day; cross-purpose budget semantics remain pending
6. Managed service is coordination only; no rent/deposit collection, custody, refund execution, or owner payouts
7. EaseMyLease resources must be isolated; the unrelated MFC project must not be read, reused, modified, or provisioned against for this work

### Decision gate

The owner’s answers to [Q01–Q03](business-questions.md#start-here) are recorded. Start remaining decisions with Q04–Q08 and Q25–Q26 for identity, quotas, category details, and listing proof. Remaining questions can be answered asynchronously by ID. No recommendation in this change is a silent default. A feature with an unresolved `BLOCKED BY` decision may be designed and tested with synthetic policy fixtures, but its business-dependent behavior must not be implemented as a production default or enabled for real users. The task list makes those gates explicit.

## Success Criteria

- The official pinned OpenSpec CLI accepts the change's artifacts and deltas
- Every requirement has at least one WHEN/THEN acceptance scenario
- Question IDs connect business uncertainty to the affected implementation and release gates
- Financial, authorization, inventory, and quota commands specify concurrency, idempotency, and negative tests
- A developer can identify what is confirmed, what is merely proposed, and what must be answered before proceeding

## References

The source planning baseline is repository master commit `2e8c23ac43eea3ec90829701ce6b748fa1695e7a`, reviewed on 1 October 2026. See [design.md](design.md), [business-questions.md](business-questions.md), [data-and-command-contracts.md](data-and-command-contracts.md), [access-and-test-matrix.md](access-and-test-matrix.md), and [technical-references.md](technical-references.md).
