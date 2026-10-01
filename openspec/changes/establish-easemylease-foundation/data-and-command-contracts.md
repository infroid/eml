# Proposed data and command contracts

These are implementation-oriented contracts, not deployed SQL or an instruction to create every table up front. Final business predicates/roles remain gated by the question register. Every feature migration must add its constraints, grants, RLS, indexes, fixtures, and tests together.

## 1. Shared conventions

- Stable UUID primary keys; foreign keys for relationships; composite references/checks when a child repeats property/unit/lease identifiers
- Server-generated `created_at`/`updated_at`; `timestamptz` for instants, explicit `date` for contractual local dates, IANA timezone where a day boundary is relevant
- Positive integer `version` on mutable workflow roots; expected version required on user-driven transitions
- Integer monetary minor units and explicit currency; positive original postings, typed linked reversals rather than mutable signed totals
- Display/translation labels separate from enum keys; no user-defined status string controls authorization
- No broad cascading deletion of executed terms, posted financial records, audit, or evidence needed by other parties
- Sensitive originals use private buckets; published media are sanitized derivatives with explicit approval
- Index relationship/policy keys, active scope/time predicates, queue status/next attempt, and unique business keys; validate representative RLS query plans before scale

## 2. Logical records and invariants

| Domain | Proposed records and key fields | Required invariants |
| --- | --- | --- |
| Identity | `profiles(auth_user_id, status, display_name, preferences)`; `persons`; `person_accounts(person_id, auth_user_id, status)`; protected contact references | One active mapping per Auth account; canonical merges are reviewed; no client changes status/person mapping |
| Scope | `organizations`; `staff_memberships(org_id,user_id,role,status)`; `property_assignments`; `property_parties(property_id,person_or_entity,role,authority_status,effective_range)` | Uniqueness for active scope; role alone is not property assignment; property verification is trusted |
| Invitations | `invitations(purpose,scope,target_binding,token_hash,expires_at,state)` | Token secret not stored plaintext; one acceptance; verified recipient and exact scope; revoke/expiry before acceptance |
| Property | `properties(private_address,location,classification)`; `units(property_id,stable_unit_ref,category,subtype,state)` | Unit belongs to one property; category residential/commercial; duplicate review does not rely solely on address text; finer inventory Q25 |
| Listing | `listings(unit_id,primary_lister,quota_owner,state,revision,public_fields,term_input)`; `listing_reviews`; `listing_reports`; `listing_media` | Quota owner is trusted; material content revision linked to proof/review; term override persists; no lease mutation through listing edits |
| Plans | `plan_definitions(code,limit)`; `entitlements(person_id,plan,effective_range,status,source)`; `entitlement_events` | Limits 1/5/25; exactly one effective policy or explicit fail-closed conflict; no client grants; counting predicate Q06 |
| OTP | `otp_budget_buckets(identity_key,scope,day_key,reserved_count)`; `otp_deliveries(delivery_key,purpose,target_digest,state,provider_ref)`; `listing_challenges(actor,listing,revision,purpose,target_digest,code_hmac,expires_at,attempts,consumed_at)` | Protected tables; no raw OTP; unique delivery key; atomic bounded counter; target/account locks ordered; challenge single-use and attempt-limited; no dependency on uncommitted Auth signup row |
| Demand | `viewings(listing,applicant,slot,state,version)`; `applications(listing,applicant,state,version)`; `application_parties` | Applicant owns own submission; review notes separated; approval alone creates no allocation |
| Contract | `offers(unit,application,terms_version,expiry,state)`; `leases(unit,category,terms_snapshot,status,version)`; `contract_parties`; `representative_authorities`; `occupants` | Entity/representative/occupant are distinct; executed terms immutable; exact legal/age rules Q19/Q25 |
| Inventory | `unit_allocations(unit_id,lease_or_offer_id,kind,date_range,blocking,state,hold_expires_at)` | One shared reservation/lease exclusion constraint on overlapping unit/date range for blocking rows; no time-dependent `now()` partial predicate |
| Coordination | `management_requests`; `coordination_agreements(property,scope,term,document_version,status)` | Optional and independent of plan; active badge derived from approved agreement; no custody/payout authority |
| Finance | `rent_schedules`; `charges`; `receipt_submissions`; `receipts`; `receipt_allocations`; `deposit_entries`; `expenses`; `external_settlement_records`; `disputes` | Posted rows immutable; unique original charge per lease/kind/period with schedule-version provenance; compatible lease/currency; allocated sum bounded; deposits separate; no payment execution fields/actions |
| Care | `maintenance_requests`; `request_updates(visibility)`; `expense_approvals(scope,ceiling,state)`; `inspections`; `inspection_versions`; `inspection_items` | Tenant/property scope; approval revision/ceiling binding; immutable acknowledged versions; no automatic financial liability from inspection acknowledgment |
| Documents | `documents(bucket,path,hash,mime,size,category,state,version,retention_rule)`; typed `lease_documents`, `application_documents`, `inspection_documents`; purpose grants | Association is authorized; pending objects invisible; executed versions not overwritten; access/retention category explicitly approved |
| Reliability | `idempotency_records`; `audit_events`; `outbox_events`; `notifications`; `device_tokens`; `consents`; `deletion_requests` | Mutation/audit/outbox result atomic; unique business event delivery; no secrets in payload/logs; consent version and recipient scope |

Use separate protected tables or column grants for sensitive fields; RLS alone does not hide individual columns. Category-specific required fields need explicit approved validation, not an unchecked free-form JSON blob. JSON can hold a versioned public form payload only with server schema validation and a clear migration strategy.

## 3. Command envelope and responses

For an authenticated command, accept `operation`, `target_id`, validated `payload`, `expected_version`, and random `idempotency_key`. Actor identity comes from a verified JWT/session, never payload. Record `(actor, operation, key)` with a canonical payload hash. The same key/hash returns the same durable result; same key/different hash returns `IDEMPOTENCY_CONFLICT`.

The transaction should:
1. Authenticate and validate live account/session policy and current scoped authority; revoked actors cannot retrieve private replay results
2. Acquire/reserve the unique `(actor, operation, key)` idempotency record. Return an existing committed same-hash result before expected-version checks; reject a changed hash. Concurrent identical keys serialize on this record
3. Acquire business locks in documented order and check expected version only for a new execution
4. Recheck state, entitlement, proof, inventory, financial, and policy prerequisites under lock
5. Write all business changes, audit, required outbox event, and durable result
6. Commit and return a stable result including entity ID/new version/status

Proposed stable error categories: `AUTH_REQUIRED`, `FORBIDDEN_OR_NOT_FOUND`, `VALIDATION_FAILED`, `STALE_VERSION`, `INVALID_TRANSITION`, `DECISION_REQUIRED`, `QUOTA_EXCEEDED`, `OTP_BUDGET_EXCEEDED`, `PROOF_REQUIRED`, `PROOF_EXPIRED`, `PROOF_MISMATCH`, `UNIT_UNAVAILABLE`, `IDEMPOTENCY_CONFLICT`, `DELIVERY_UNKNOWN`, `TEMPORARILY_UNAVAILABLE`. Return safe field errors and server reset/retry timestamps where appropriate; no internal SQL, private existence, or secrets. Unknown commit state is not a failure to be retried with a new key.

## 4. Command/transaction catalog

| Command family | Actor and core checks | Locks / transaction result | Important gates |
| --- | --- | --- | --- |
| Create/copy/restore listing | Verified accountable lister or authorized on-behalf operator; unit/owner consistency | Quota owner/effective entitlement, then unit/listing; acquire counted slot and draft result once | Q04/Q06/Q08/Q25 |
| Edit/submit/publish listing | Current authority, expected revision, approved completeness, review and listing proof | Listing/revision; consume proof with submission action if policy requires; public projection changes atomically | Q08/Q25/Q26 |
| Archive/transfer listing | Approved authority and lifecycle constraints | Affected quota owners in UUID order, unit, listing; release/acquire slots without touching lease | Q06/Q11 |
| Change plan | Trusted administrative or verified approved billing source | Quota owner then listings in ID order; apply effective entitlement and approved retained set | Q07/Q09 |
| Reserve OTP send | Authenticated hook or authenticated listing challenge issuer; trusted target and scope | Budget keys sorted by key; atomically deduplicate delivery and reserve applicable account/phone buckets | Q04/Q05/Q22 |
| Verify listing challenge | Same actor/phone/listing/revision/purpose, allowed attempts and expiry | Listing then challenge/proof, consistently with submission; increment failed attempts atomically or store verified proof; consumption later atomic with action | Q26 |
| Accept invitation | Verified intended recipient, current invitation/scope | Invitation then membership; accept once with role/audit | Q11/Q25 |
| Review application | Approved reviewer and required consent/data | Application expected version; decision and applicant-visible event; no allocation | Q12/Q19 |
| Accept offer | Correct party, current offer terms, eligible inventory | Unit then offer/allocation/lease; expire eligible stale holds, create hold/draft once | Q13/Q25 |
| Activate lease | Authorized verifier, execution/party/handover requirements | Unit then lease/allocation; convert existing hold without releasing gap; trigger approved schedules | Q13/Q16/Q25 |
| Renew/amend/close lease | Approved party/approver and evidence | Unit/lease and affected allocation; term history, closure review, access changes | Q14/Q16/Q17 |
| Verify/allocate receipt | Authorized reconciler, correct evidence/scope/currency | Receipt submission/receipt then charges in ID order; one immutable posting and allocation | Q11/Q17 |
| Reverse posting / deposit entry | Approved correction actor, reason, compatible evidence | Original entry and affected allocation/charge/deposit roots; linked reversal once | Q16/Q17 |
| Approve expense / close repair | Scope, ceiling, responsible payer and policy | Request/quote/approval revision; state, evidence, event | Q18 |
| Finalize document | Current uploader/association, validated object facts | Document/pending upload; expose only after validation; no executed overwrite | Q19 |

Privileged RPCs are not callable directly by mobile `anon`/`authenticated` roles. Revoke default `PUBLIC` execute. Prefer invoker functions under a restricted server role where possible; if a definer helper is required, isolate its schema, lock down `search_path`, validate actor, and test grant boundaries. Never grant a service-role key to the app. The exact Edge-to-DB invocation must be tested against the pinned Supabase setup.

## 5. Proposed state machines

These names organize review and tests. Guards/actors must be finalized with the listed questions; do not implement them as automatically approved policies.

| Aggregate | Proposed allowed flow | Required guard / reversal behavior |
| --- | --- | --- |
| Listing | draft → submitted → published; submitted → needs_changes/rejected; published ↔ paused; eligible state → archived; restore → draft | Counted set Q06; proof/review revision Q26; archive affects advertising only; reserved/occupied is derived from allocations, not a second occupancy authority |
| Viewing | requested → confirmed → completed/no_show; requested/confirmed → cancelled; reschedule creates version | Approved actor/scheduling Q12; cancelled visit loses directions access |
| Application | draft → submitted → needs_information → submitted; submitted → approved/rejected/withdrawn; approved → offered/expired | Human decision Q12; no implied hold; sensitive uploads remain party-scoped |
| Offer/hold | proposed → accepted/expired/withdrawn; accepted → hold_active → converted/expired/cancelled | Terms/party snapshot; explicit expiry Q13; unit locked; executing agreements require reviewed expiry rule |
| Lease | draft → awaiting_execution → ready_for_move_in → active → notice_given → closed; eligible pre-active → cancelled | Execution/handover Q13; notice Q14; closure Q17; active terms not deleted |
| Coordination | requested → under_review → agreement_pending → active → ending → ended; requested → declined | Signed/reviewed scope Q15; current assignment and handover; no money custody |
| Evidence/receipt | submitted → needs_information/rejected/verified | Verification posts once; posted rows use reversal/replacement, never status rollback |
| Repair | open → triaged → awaiting_approval/scheduled → in_progress → resolved → closed; resolved/closed → reopened | Quote scope Q18; reopen reason; completion evidence; no fabricated emergency response |
| Document | pending → quarantined → available/rejected; available → superseded/retained/deleted under policy | Real object validated; granted purpose; retention/legal holds Q19 |
| OTP delivery | reserved → dispatching → accepted/failed/unknown; unknown → reconciled outcome | Durable reservation before side effect; no blind resend; failure counting Q05 |

No arbitrary `PATCH status` endpoint is acceptable for these aggregates. Each transition has an allowlisted command, actor, expected state/version, fields, reason, and event. Invalid transitions fail server-side even if an old mobile version displays an obsolete button.

## 6. Date, quota, and allocation algorithms

**Calendar terms:** Store the chosen duration/unit or explicit dates and the derived proposed dates. Residential initial input is 11 calendar months, editable. Specify end-of-month calculation, inclusive contract wording, and conversion to exclusive storage end only after Q16; never use `11 * 30 days`. Executed terms store the reviewed dates.

**Quota:** Under the approved Q06 predicate, serialize on the quota owner before evaluating current effective entitlement and counted records. A cached counter is an optimization with reconciliation and constraints/locks, not independent truth. Every operation that changes the counted set uses the same path. Transfer locks all affected owners in stable order. Downgrade and creation share that lock.

**Allocations:** Use one range exclusion constraint for `(unit_id, overlapping [start,end))` over blocking rows. A transaction locks the unit, updates stale eligible hold states using server time, and then inserts/converts the allocation. Do not put `now()` in the exclusion predicate. A periodic sweep is cleanup, not correctness. If the business needs turnover gaps or room/bed inventory, add it explicitly via Q25/Q14 rather than weakening overlap protection.

**Ledger:** Schedule effective periods cannot overlap for the same obligation kind. Original charge uniqueness is `(lease, charge_kind, billing_period)`, not a new charge simply because a schedule version changed. Preserve the version used; approved adjustments/corrections have explicit distinct types and links. Derive charge status from original amount minus valid allocations plus applicable reversals under the approved credit rules. A receipt's allocated sum cannot exceed its verified amount; a charge's applied total cannot exceed permitted balance. Lock rows for both calculations. Currency is immutable; no cross-currency netting. Summaries include source/version and clearly separate unverified/disputed events.

## 7. External side effects and uncertainty

Provider calls happen outside database transactions and have explicit accepted/failed/unknown outcomes. An HTTP success is provider acceptance, not guaranteed handset delivery. A database commit is an in-app record, not a bank transfer. Job retries must preserve correlation IDs and stable business keys.

For sign-in hooks, do not persist OTP plaintext or require a foreign key to an Auth user whose signup transaction is not committed. For listing challenges, store a keyed code digest and attempt state; use a server secret from an approved secret store, constant-time verification, and a cryptographically secure generator. Expiry and attempt/cooldown settings are reviewed technical security configuration; business proof freshness and counted event remain Q05/Q26. A failed/unknown delivery cannot silently create a second send outside the budget.
