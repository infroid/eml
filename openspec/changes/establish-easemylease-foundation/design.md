## Context

The repository currently contains four planning documents and no app, migrations, deployed backend, or OpenSpec baseline. This change specifies proposed future behavior, not a reverse-engineered implementation. The owner has chosen Flutter/Dart for iOS/Android and Supabase; outside owners can list; plans permit 1/5/25 listings; WhatsApp confirmation is limited to three per user per day. The latest answers add explicit residential/commercial separation, an editable 11-month residential default, lister-specified terms, coordination-only service, and OTP for both sign-in and listing confirmation.

Question IDs in [business-questions.md](business-questions.md) are the decision source. Technical invariants below can guide local design without inventing business answers. A `BLOCKED BY` marker prevents the affected business-dependent implementation or real-user activation until that answer is recorded and the spec/tests are updated. This is not a production policy engine where arbitrary runtime defaults substitute for approval.

## Goals / Non-Goals

**Goals**
- One understandable mobile app for applicants, tenants, owners/listers, assigned staff, and administrators
- Distinct residential/commercial workflows with reusable common infrastructure
- Enforce quota, inventory, authorization, and ledger correctness at transaction boundaries
- Trace every major command to scenarios, negative access tests, and owner decisions
- Keep optional coordination separate from listing plans and money custody
- Make failures, offline state, disputed records, and unapproved features explicit

**Non-goals**
- Web/admin websites, separate staff app, microservices, or unrelated infrastructure changes
- Nightly/holiday booking, room/bed inventory, or commercial subtype policy without Q25/scope review
- Rent/deposit collection, custody, automated refunds, owner payouts, rent guarantees, or master leasing
- Invented subscription prices, fee schedules, late charges, commercial legal norms, or legal compliance assurances
- Automated tenant eligibility decisions, a vendor marketplace, or a full chat/accounting platform

## Decisions

### 1. Small mobile/backend split

Use one Flutter package, separated into feature views/view models, typed Dart repositories, and platform services. Use `supabase_flutter` for Auth/data/storage. Current planning recommends `go_router` and a simple `ChangeNotifier`/dependency-injection approach; package versions and secure-storage APIs must be pinned and proven at implementation. Small Supabase Edge Functions may use Deno/TypeScript, without adding an independent backend.

RLS-scoped reads and tightly allowlisted ordinary field edits use the authenticated client. Consequential commands pass through a server boundary and a single Postgres transaction. The server verifies the real actor from the JWT; payload `actor_id`, role, plan, totals, and timestamps are never trusted. Transaction authorization uses current memberships/relationships. A privileged server client is not a substitute for authorization.

### 2. Seven cohesive capabilities, one initial proposed change

The capability boundaries correspond to identity, marketplace, plans, rental lifecycle, financial records, property operations, and mobile/platform concerns. The auxiliary contracts give a coherent implementation model without making every table a capability. This is one foundational planning change because there is no existing system to amend. Implementation may later split into smaller approved changes while preserving IDs and decision traceability.

Main `openspec/specs/` remains empty until implemented changes are verified and archived through the official workflow. CLI validity proves structure, not business approval or implemented behavior.

### 3. Property, unit, listing, and lease are separate

A property identifies the physical site and private ownership/address; a unit identifies inventory; a listing advertises that inventory; a lease records executed terms. Residential/commercial category belongs to listing/unit classification and is snapshotted in accepted terms. Advertising changes do not alter contracts.

New residential advertisements default to **11 calendar months**, visibly editable. Date arithmetic uses calendar-month rules selected with Q16; eleven months is not a fixed number of days. Commercial term input is explicit pending an approved jurisdiction/template decision. Do not infer an Indian registration exemption or a universal commercial duration. Commercial legal entities/representatives and residential occupants are distinct relationships, gated by Q25.

### 4. Identity and phone verification have limited meaning

An Auth user is a login identity; an internal accountable person links known identities only through a reviewed process. A phone is a verified contact/possession signal, not proof of a unique person, ownership, or company authority. Database keys can prevent known-account/device bypass but cannot identify every human with multiple phones. Q04 must define acceptable enforcement/recovery tradeoffs rather than promising impossible uniqueness.

Public signup cannot create staff roles, entitlements, ownership verification, or representative authority. Those require audited trusted workflows. Role selection in the app only changes navigation.

### 5. Two OTP purposes, one proposed dispatch boundary

**Sign-in:** Supabase Auth creates and verifies its own OTP/session. A signed Send SMS HTTP Auth Hook supplies the approved WhatsApp transport and enforces the daily budget even for direct Auth calls. Its label does not require SMS delivery; the custom-hook/provider integration must be proven against the pinned deployed Auth version. Never custom-validate a Supabase sign-in OTP.

**Listing confirmation:** A separate authenticated action-challenge command creates a cryptographically random code and verifies a keyed digest under a server secret. It binds the actor, verified phone, purpose, listing, material revision, expiry, attempt count, and one-time consumption. The plaintext exists only for immediate approved provider dispatch, never in logs/database/job payloads. This challenge cannot issue a session, update a phone, or be accepted by the sign-in verifier. Freshness/material-edit policy is Q26.

**Shared budget recommendation:** Both delivery paths call one atomic budget service. Q05 still decides shared versus per-purpose counting, day timezone, counted event, and failure treatment; no production default may be chosen. The proposed shared budget is deliberately shown as a recommendation, not confirmed. Stable request identity deduplicates retries. A new resend has a new request identity and follows the same cap. Verification retries do not generate another send, but have independent brute-force limits.

**Delivery correctness:** The hook verifies signatures/timestamps over raw bytes. It derives target phone and stable event identity from the trusted payload supported by the deployed version. Do not blindly deduplicate by an HTTP webhook ID: retries may use new IDs. Prove stable metadata or use an approved keyed digest of the signed payload. Quota persistence must not depend on an uncommitted new Auth user row. Unknown provider acceptance is reconciled, never blindly resent. Hook execution has a short documented budget, so test timeout behavior.

Current official Twilio Verify documentation says India WhatsApp requests fall back to SMS. Consequently, native Twilio Verify cannot be assumed to satisfy a WhatsApp-only India launch. A custom hook with approved WhatsApp authentication-template transport is a candidate, not provisioned or guaranteed. Provider, destination, consent, template approval, cost, and fallback remain gated.

### 6. Transactions own hard invariants

Use row locks plus constraints, not a read-count/write gap. Quota commands serialize on the accountable person's effective entitlement. Unit allocations combine reservations and leases in one exclusion-constrained date-range table. Financial commands lock receipts/charges and enforce compatible scope/currency, immutable posting, and bounded allocations. Optimistic versions prevent stale user edits. Stable lock order prevents avoidable deadlocks.

Every consequential transaction commits its result, audit, idempotency record, and outbox event together. An external provider call is never treated as an atomic database side effect. Outbox/delivery state reconciles uncertainty; it must not repeat leases, money records, or spending approvals.

### 7. Coordination-only records

The confirmed operating boundary excludes money movement. Proposed rent schedules, receipt evidence, deposits, expenses, and settlements are informational records of obligations and external events. Payment evidence is unverified until the authorized reconciler approves. Posted entries are immutable; corrections reverse and replace. Listing-subscription purchases are a separate undecided billing capability and cannot be confused with rent collection.

Q16/Q17 settle whether/how the informational ledger should operate, who verifies it, and all amount/date/credit rules. No invented late fee, refund, netting, or owner payout appears in the implementation.

### 8. Private by default, intentionally public projection

Private addresses, contacts, current occupants, application documents, agreements, evidence, and staff notes remain in private relations/buckets. Discovery queries only an explicit sanitized listing projection and sanitized approved photo derivatives. Broad joins against private property tables must not be exposed anonymously. Detail views use safe invoker semantics or equally reviewed grant isolation.

Documents have typed associations and category/purpose grants, not a generic unvalidated `entity_type/entity_id`. Knowing an object path is not authorization. Short-lived signed URLs are bearer capabilities: authorization is checked at issuance, but an already issued URL may remain usable until expiry. CDN/cache lifetime can differ from token expiry. For revocation-sensitive evidence require live-authorized serving (authenticated Storage or a proxy with verified no-stale-cache behavior), and test warm CDN/device caches after revocation. Already downloaded copies cannot be recalled. Do not delete contractual evidence merely to revoke one user, or claim RLS revokes existing bearer links instantly.

### 9. Mobile consistency over optimistic success

One session repository drives routing. Core screens expose loading/data/error/stale/pending/permission-lost states. Preserve safe form drafts and selected role but clear private account data on logout. Low-sensitivity read caching is acceptable; consequential commands require online acknowledgment and idempotent recovery. No offline auto-send of lease activations, approvals, or financial postings.

Native secure storage protects session material. Media picker cancellation, Android process interruption, duplicate links, cold/warm notification taps, and denied permissions are first-class tests. Maps, push, and e-signing remain optional gated integrations; in-app lists/inbox function without them.

## Risks / Trade-offs

- **Identity ambiguity:** Phone-based accounts are convenient but do not establish a unique person; Q04 defines practical enforcement and recovery
- **Dual-purpose OTP:** Separate action proof is more work than reusing login, but prevents cross-purpose/revision replay; both paths require common-budget concurrency tests
- **Commercial breadth:** Category separation is confirmed, while subtypes/entity representation remain open; production commercial activation waits for Q25
- **Strict quotas:** Counting all non-archived listings is recommended but can surprise users; Q06/Q07 must approve copy, states, and downgrades
- **Manual reconciliation:** Coordination-only avoids custody scope, but unverified evidence must never appear as settled cash
- **Signed links and mobile caches:** Revocation has unavoidable bearer-link/cache considerations; short lifetimes/minimal caching reduce exposure and must be honestly tested
- **Single backend:** Simpler operations, but privileged functions and RLS need deliberate testing and backup of both database and file bytes
- **Open decisions:** The document is detailed enough to implement invariants but intentionally cannot decide commercial, financial, privacy, or legal policy for the owner

## Migration Plan

This is greenfield documentation, so there is no data migration or rollout in this change. Subsequent implementation starts locally with synthetic fixtures. Apply approved schema changes in versioned migrations with grants, RLS, constraints, indexes, seed fixtures, and tests together. Verify fresh install and upgrade behavior; do not edit Supabase managed schemas except supported policy integration points.

Before hosted rollout: approve dedicated EaseMyLease target and budget, pin dependencies, run full acceptance and negative tests, verify restores, review store/privacy terms, and obtain operational publishing approval. MFC is outside all target lists. Rollback plans must specify compatible app/backend versions, feature disablement, reversible migrations, and preservation of posted/audit records; destructive rollback is not a default.

## Blocking Decisions

All business-affecting questions are enumerated in [business-questions.md](business-questions.md) and explicitly block their task groups. Q01–Q03 answers are recorded. Q04–Q26 remain pending; Q05 (shared OTP budget), Q06/Q07 (count/downgrade), Q25 (commercial representation/fields), and Q26 (listing-proof timing) are especially important before foundational implementation.

## Implementation Contracts

See [data-and-command-contracts.md](data-and-command-contracts.md) for entity keys, state transitions, transaction sequencing, and error contracts; [access-and-test-matrix.md](access-and-test-matrix.md) for authorization and test traceability; and [technical-references.md](technical-references.md) for current source checks. These proposed contracts are subordinate to explicit owner answers and the capability requirements.
