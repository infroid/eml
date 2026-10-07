# Proposed data and transactional contracts

These are implementable engineering proposals, not deployed schema. Confirmed behavior is in capability specs and D01–D24; G/T gates identify remaining approval or validation. Add each feature with constraints, explicit grants, RLS, indexes and synthetic tests. Do not scaffold retired tenancy/ledger/repair entities as accidental scope.

## Data conventions

UUID keys; server timestamps; immutable `created_at`; optimistic integer versions on mutable roots; `timestamptz` for instants and explicit local timezone for availability/monthly cycle rules. Money uses integer minor units plus currency and immutable accepted price/quote snapshots. Sensitive links use typed foreign keys, not unchecked generic entity IDs. Repeated property/PIN/listing relationships require composite consistency checks. No broad cascade deletion of audit/evidence required by other parties.

| Domain | Logical records / key fields | Invariants |
| --- | --- | --- |
| Identity | profiles(Auth ID,status,setup state); server-owned EML account mapping; verified provider identities; protected verified phone references; passkey/session assurance records | Google/Apple session precedes phone entry; phone binds to that same account; linked providers preserve quota owner; no client-driven identity merge |
| Setup OTP | account-day usage(account,day,count); phone-day usage(phone digest,day,count); immutable setup intents(account,target,purpose,key,payload hash,day,state); delivery attempts(intent,event key,outcome,provider ref) | Both counters cap3, locked/incremented atomically before dispatch; failures included/no refunds; one logical retry never sends twice; no plaintext OTP |
| Action proof | intents(actor,operation,listing,revision,challenge ID,expiry,state); proof consumption | Required signed UV and Auth-verified actor; one permitted action/revision; single-use, short-lived; backend-only writes |
| Recovery | cases(account,role,reason,state,reviewer,decision); typed recovery documents | Central-purpose access only; required tenant/lister/incident evidence; no automatic document-only account takeover |
| Staff | applications(applicant,GPS-mapped PIN,mapping status); memberships(user,status); PIN assignments; PIN coverage flags | Staff pending until central approval; one current PIN per regular staff; fixed until central reassignment; many per PIN |
| Property/listing | properties; rentable units(category,type,parent); listings(lister,quota owner,state,approved revision,proposed revision,private unit number) | One accountable account, no broker team workspace; room/whole-home distinction; location scope consistent |
| Publication | content revisions; immediate commercial fields(price/availability version); review decisions; reports; authority declarations | Approved projection never shows proposed content; price update not overwritten by old content approval; reports do not auto-hide |
| Media | sections(room/area kind); assets(hash,type,size,state,original/derivative); YouTube link; floor-plan asset | One or two photos per applicable room/area, relevant non-room area sections; floor plan optional; validated derivatives only public; private evidence never public |
| Discovery | sanitized public listing projection; favourite(account,listing); completeness model version | Filter/relevance then completeness then tier tie; private favourites; no saved-search/alert entities |
| Plans | price definitions; subscriptions(account,period,price snapshot,consent,provider,state); entitlements(effective interval) | Caps1/5/25; all non-archived counted; unique effective entitlement; deterministic newest-created downgrade retention; unset prices cannot be sold |
| Availability | rules(listing,operator,timezone,weekdays,window,duration); date exceptions; optional minimized handoff event | Default30min adjustable; no reservation or capacity consumption; contact resolved live |
| Coordination | requests; accepted quotes(scope,fixed amount/currency,acceptance evidence); service status; property responsibility; paid cycles; cancellation | Independent PIN switch; one responsible staff; fixed quote; activation requires confirmed payment+staff; no unpaid active period |
| EML billing | provider events; verified fee payments; charge attempts; renewal consents; receipts for EML products | No tenant rent/deposit ledger; unique renewal business key; authenticated provider state; recording not proof without verification |
| Reliability/privacy | idempotency; audit; outbox; in-app notifications; device tokens; evidence access grants; consent/retention/deletion cases | Atomic mutation/audit/result/outbox; no secrets in payload; recipient checked at delivery; retention approved before real evidence |

## Command envelope and idempotency

Input: operation, target, validated payload, expected version and random idempotency key. Actor comes from the verified user/session, not request body. Authenticate and reauthorize before revealing replay results. Under a unique `(actor,operation,key)` record, compare canonical payload hash: same committed payload returns the prior result **before** expected-version checks; changed hash fails. Concurrent same-key attempts serialize. A revoked actor cannot retrieve private historical results.

For a new execution, acquire business locks in fixed order, validate expected version/current policy, write business rows plus audit/outbox/idempotency result and commit together. A failure in required audit/result rolls back the mutation. Provider effects occur outside the transaction, with separate durable attempt/outcome records. Timeouts produce unknown, not permission to issue a fresh charge/send.

Safe error categories: AUTH_REQUIRED, SETUP_REQUIRED, FORBIDDEN_OR_NOT_FOUND, VALIDATION_FAILED, STALE_VERSION, INVALID_TRANSITION, GATE_UNRESOLVED, QUOTA_EXCEEDED, OTP_BUDGET_EXCEEDED, PROOF_REQUIRED/EXPIRED/MISMATCH, IDEMPOTENCY_CONFLICT, DELIVERY_UNKNOWN, PAYMENT_UNCONFIRMED, STAFF_UNAVAILABLE, TEMPORARILY_UNAVAILABLE. Include safe field errors/current version/server reset time where authorized; exclude SQL, secrets and private existence.

## Transaction and command catalog

| Command | Mandatory checks | Lock/result contract |
| --- | --- | --- |
| Begin/finish setup | Verified Google/Apple-backed account before phone, same-account target binding, server-owned immutable intent, signature/attempt limits | Sorted account-day and phone-day locks; either exhausted means no dispatch/partial debit; increment both before accepted send; failures remain consumed in an independently committed reservation even if Auth rolls back; Auth verifies phone for same user |
| Begin/finish action proof | Verified account, operation/listing/revision, actual Auth challenge/assertion, signed UV | Intent then listing/proof locks in a documented consistent order across verification/consumption; store verified server result, never client boolean |
| Create/copy/restore listing | Current lister scope, category/schema, effective quota | Quota owner then listing; count under lock; create/restore and result once |
| Submit/approve content | Declaration, required action proof, media validation, exact proposed revision, reviewer scope | Quota owner if count changes, listing then proof/revision; preserve immediate fields; publish only approved projection |
| Edit price/availability | Current lister/operator scope, field allowlist and expected immediate-field version | Listing; immediate fields update without copying unreviewed content or reviving hidden/disabled state |
| Pause/archive/reconfirm | Current authority and independent visibility reasons | Listing with current freshness; archive changes counted set under quota lock; reconfirm clears only freshness reason |
| Scheduled downgrade | Effective paid end, resulting tier and deterministic newest-created N; failed renewal → Free | Quota owner then listing IDs; newest creation order, stable ID tie; excess system-archive with plan reason |
| Staff approve/reassign | Central authority, valid mapped/resolved PIN, evidence/minimal purpose | Membership then PIN/property assignments; one current PIN, live privilege recalculation and atomic reconciliation of affected property responsibilities |
| Moderate report | Exact listing/revision and reviewer PIN or central fallback | Report/listing; audit decision; reports alone have no visibility side effect |
| Update availability | Self-managed lister or responsible managed staff, live listing version | Calendar root/version; recurring rules and exceptions; no bookings/holds |
| Resolve WhatsApp contact | Verified account, public eligibility, current service/assignment | Read current routing; use assigned work or central fallback; no private link cache as authorization |
| Accept quote / activate | Central authority, manually evidenced lister acceptance, enabled PIN, confirmed fee, assigned staff | Property service then responsibility/payment cycle; one immutable fixed quote, activation and month start |
| Renew/cancel/end/resume | Consent, fixed amount, provider verification, current paid interval/staff prerequisites | Service/subscription and unique cycle key; never double charge/extend; paid-end transition and routing/outbox together |
| Complete recovery | Central recovery authority, required evidence checks, approved replacement verification | Case/account and credential/session workflow; fail closed through partial failures, audit every privileged step; T02 defines safe recovery orchestration |
| Finalize evidence | Case-purpose association, authenticated uploader, validated object facts | Upload/document; expose only after validated finalization; no object-path ownership shortcut |

## State and visibility model

- Listing review: draft → submitted → approved or rejected/needs_changes; resubmission creates a new proposed revision. Approval history is immutable
- Listing visibility is derived from independent conditions: approved content, publication enabled, current quota, freshness, and no admin hide. A single client boolean cannot override these
- All paid-end downgrades retain newest-created N currently non-archived listings without a user-selected override; failed Pro/Max renewal becomes Free with N=1. Existing manual archives are not automatically restored and retained drafts remain nonpublic.
- Archive is historical/non-counted. Technical downgrade mapping uses archive reason plan_downgrade and “disabled by plan” UI; restoration reacquires a slot and retains all review/freshness gates
- Staff application: pending_mapping/pending_review → approved or rejected; approved membership can be suspended/revoked. GPS movement never changes approved PIN
- Coordination: requested → quoted → accepted_pending_payment_and_staff → active → cancel_at_paid_end / payment_failed_until_paid_end → inactive/paused. Resume requires new confirmed paid coverage and staff availability, with central approval. No changing agreed-fee state
- Recovery: requested → evidence_pending → central_review → approved_pending_secure_reset → completed or rejected. Government ID alone is not an automatic account-transfer endpoint
- Delivery/payment attempt: reserved/created → dispatching → accepted/confirmed, failed or unknown; unknown → reconciled. Duplicate/reordered events cannot recreate the business effect

These are proposed technical state names, not additional owner policy. No generic PATCH status endpoint may bypass named-command guards.

## Detailed invariants and adversarial cases

**Publication concurrency:** bind review to content revision and price/availability to a separate version. If content approval loses a race, return STALE_VERSION or publish only the exact reviewed version. Unit/type/location moves recheck resulting PIN review scope. A pending move cannot expose its proposed content under an unrelated staff assignment.

**Freshness:** server time, not device time, drives the 30-day age. Store a distinct reconfirmed timestamp; sweep condition is rechecked under row lock. Once approved, initial publication's freshness anchor must be explicit in implementation tests. User reconfirmation must not undo admin hiding, unapproved content or plan disabling.

**Setup OTP budgets:** failed/unknown admitted sends count at account AND phone level. Provider/session/phone changes cannot reset a known quota owner. An old intent crossing midnight keeps its original charge; a changed payload with the same key is rejected. A new resend after a definitive failure is a new counted request. Concurrent requests for different phones contend on the same account counter; different accounts targeting one phone contend on its phone counter. Verify all Auth/direct-call paths and callback account consistency.

**Quotas:** use the same account lock for all count-increasing operations and effective plan transitions. Counting is account-based, not perfect human deduplication; protected phone identity limits address known account recreation, but do not claim detection of every multi-phone person. No collaborators silently acquire their own duplicate capacity for a listing.

**Monthly service:** preserve accepted fixed quote and immutable charged-period snapshot. Activation-based month arithmetic, end-of-month anniversaries, timezone and later-resumption cycle boundaries must be explicit under T03/G02 before live charges. Do not invent a 30-day month, prorated refund, free grace period, backdated paid service or auto-charge without consent.

**Cancellation/refunds:** voluntary mid-cycle Pro/Max cancellation preserves paid access to period end and creates no automatic prorated refund. Honor law/provider/store-required refund outcomes; verify and audit the refund/event and reconcile entitlement using the approved provider contract without inventing an absolute no-refund policy. This does not create a customer self-service refund-execution feature or authorize live transactions during development.

**Payment truth:** provider acceptance is not necessarily settled payment. Activation uses the approved confirmed state; uncertain callbacks require reconciliation. Unique provider event ID plus stable product/subscription/cycle business key protects against duplicates with different delivery IDs. A subscription screenshot is not authority to grant capacity or active service.

**Recovery:** ordinary review proof and exceptional recovery documents live in distinct categories/grants. Tenants do not need property registration papers; listers do. Non-theft number loss is not relabelled theft to force a police FIR. No real evidence is collected until lawful intake/retention and central review roles are configured. Do not disclose one claimant's existing account information to an unverified claimant.

**Database access:** explicit grants AND RLS on exposed tables, `USING` and `WITH CHECK` for updates, trusted field restrictions, safe invoker views and no user-editable authorization metadata. Service-only RPCs revoke PUBLIC/anon/authenticated execution and check actor scope explicitly. Definer helpers, if unavoidable, are private and have fixed search path/minimal grants. Service secrets stay server-side.

**Storage:** typed case/listing associations, validation/quarantine, immutable evidence versions, orphan cleanup after approved retention. Sensitive delivery uses live authorization with tested no-stale-cache behavior; signed link expiry is not instant revocation. Already downloaded copies are outside technical recall. Database backups alone do not restore file bytes.
