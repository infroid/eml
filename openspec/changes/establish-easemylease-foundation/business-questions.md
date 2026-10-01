# Business decisions to answer later

**Status:** Q01–Q03 record the owner’s answers on 1 October 2026. Remaining questions are pending. Recommendations are suggestions for review, not accepted rules. Reply by ID, for example `Q04: one verified personal phone per account; Q05: one shared budget`. Answer a group at a time; no need to answer all at once. If an answer needs discussion, say so rather than accepting a default.

## How answers become requirements

- Record the answer, date, decision-maker, and source alongside the question
- Update the affected requirement, design contract, and acceptance tests in the same change
- Remove a `BLOCKED BY` marker only after its choices are explicit; a general approval to build does not answer contradictory alternatives
- Re-review downstream effects. A holiday-rental answer, for example, requires a booking/inventory/payment design change rather than relabeling a monthly lease
- Never renumber IDs. Superseded answers retain their history

Priority: **P0** blocks the foundational business model; **P1** blocks the named feature; **P2** blocks public launch/scale and may wait while unrelated local development proceeds. A deferred feature stays disabled; deferred does not mean implicitly accepted.

## Start here

These first three questions have already been asked in conversation; their answers are recorded here with stable IDs.

### Q01 — Property categories and lease terms [answered; remaining details in Q25]

**Owner answer, 1 October 2026:** “There should be clear bifurcation between commercial and residential properties. For residential a standard 11 month and for commercial whatever is the standard. The person listing it may specify.”

**Confirmed interpretation:** Residential and commercial are separate listing categories and discovery/form paths. A new residential listing defaults to 11 calendar months and the lister can change it. Commercial listings require the lister to specify a term; there is no universally valid commercial standard to silently impose. Proposed commercial templates need jurisdiction-specific review before use.

**Scope still requiring detail:** Q25 covers commercial subtypes, legal-entity tenants/representatives, and inventory granularity. Holiday/nightly stays have not been requested by this answer and are outside this lease-focused change unless separately requested. The 11-month value is a product default, not a claim about registration, tax, enforceability, or legal exemptions.

**Affected:** `LIST-01`, `LIST-02`, `LIFE-03`–`LIFE-09`, `FIN-01`. **Status:** Answer recorded; category-specific unresolved rules remain gated by Q25.

### Q02 — Managed-service money boundary [answered]

**Owner answer, 1 October 2026:** “Only coordination.”

**Confirmed interpretation:** EaseMyLease coordinates. It does not collect or hold rent/deposits, execute refunds, or pay owners. Proposed financial features record obligations and independently verified payments made elsewhere; they cannot initiate money movement or imply custody. Listing-plan subscription billing remains the separate unresolved Q09.

**Remaining detail:** The exact coordination services, fees, agreements, and authority are Q11/Q15; the value and verification rules for informational records are Q16/Q17. A master-lease/sublease operating model is not introduced by this change.

**Affected:** `LIFE-06`, `FIN-01`–`FIN-07`. **Status:** Answer recorded; no payment-collection implementation is authorized or proposed.

### Q03 — WhatsApp OTP purposes [answered]

**Owner answer, 1 October 2026:** “Both.”

**Confirmed interpretation:** WhatsApp OTP is required for sign-in and for listing confirmation. Successful sign-in alone does not confirm a listing. Listing confirmation uses a fresh, server-verified, single-use proof bound to the authenticated account, purpose, listing, and relevant revision. Listing confirmation cannot issue an Auth session or change the verified phone.

**Remaining detail:** Q05 asks whether the three-per-day limit is one shared budget across both purposes (recommended), plus day/failure semantics. Q26 asks confirmation freshness, which edits require reconfirmation, and interaction with review/publication. Do not silently decide either policy.

**Affected:** `AUTH-01`–`AUTH-04`, `LIST-02`. **Status:** Answer recorded; dispatch/quota/publication policy remains gated.

## Identity and confirmation

### Q04 — What is one user, and how do phone changes work? [P1]

**Question:** Is one verified personal phone/account the practical identity for limits? May families share a phone, may one person have multiple phones, and how should lost/recycled numbers, account deletion/recreation, and entitlement transfers be reviewed?

**Recommendation:** One active verified personal phone per account, one accountable person per allowance, and manual verified recovery/merge with preserved quotas and history. Do not claim a phone number proves a unique human.

**Why it matters:** Anti-abuse, privacy, recovery, co-ownership, and counting all depend on this. Define what evidence support may request and who may approve a merge; avoid collecting identity scans by default.

**Blocks:** Identity migration/recovery and real allowance enforcement. `AUTH-02`, `AUTH-04`, `PLAN-01`. **Answer:** Pending.

### Q05 — Precisely what counts toward three per day? [P1]

**Question:** Is the three-per-day cap one shared budget across sign-in and listing confirmation, or a separate budget per purpose? Count dispatch attempts, provider-accepted sends, or successful confirmations? Which timezone resets the calendar day? Do failed/unknown sends consume quota, and is any SMS fallback permitted?

**Recommendation:** One shared maximum of three across both purposes; reserve before dispatch; count new attempts including ambiguous failures, deduplicate the same delivery event, and use one server-controlled day in the approved launch timezone. Show reset time. Keep WhatsApp-only unless a fallback is explicitly accepted.

**Why it matters:** The confirmed cap cannot be correctly implemented without semantics. Refund after a timeout can permit extra sends. For an India launch, current Twilio Verify documentation says WhatsApp falls back to SMS; provider choice must meet the approved channel rule.

**Blocks:** Real OTP dispatch, reset calculations, and provider selection. `AUTH-02`–`AUTH-04`. **Answer:** Pending.

## Listings and paid plans

### Q06 — What consumes a listing slot? [P1]

**Question:** Do drafts, pending review, rejected, paused, reserved, and occupied listings count, or only published listings? Is the allowance per person, owner business, or verified account? What is the rule for duplicate homes, co-owners, and listings created by staff?

**Recommendation:** Count every non-archived listing against its verified primary lister/person; edits retain the slot, archive releases it, restore reacquires it, and staff/collaborators share that same allowance. Review duplicates by physical unit.

**Why it matters:** Defines the 1/5/25 transaction predicate and stops status changes, collaborators, or retries bypassing the cap.

**Blocks:** Listing creation/restore and entitlement enforcement. `PLAN-01`–`PLAN-03`, `LIST-01`–`LIST-02`. **Answer:** Pending.

### Q07 — What happens on downgrade, expiry, or plan dispute? [P1]

**Question:** When does the lower limit take effect, what happens to surplus advertisements, is there a grace period, and which listings survive if the owner does not choose?

**Recommendation:** Let the owner choose before an effective change; archive surplus advertising transactionally at that time with an approved deterministic fallback. Preserve leases, financial history, documents, and necessary access. No unbounded grandfathering.

**Why it matters:** Determines scheduled jobs, visibility, customer communication, and inventory history. Do not automatically archive arbitrary homes without an agreed fallback.

**Blocks:** Live downgrades/expiry handling. `PLAN-04`. **Answer:** Pending.

### Q08 — Who may publish, verify, and moderate listings? [P1]

**Question:** Are individual owners, brokers/agents, and owner businesses all allowed? What evidence establishes authority to list? Must every listing or material edit be reviewed, by whom, with what prohibited-content, duplicate, report, takedown, and appeal policy?

**Recommendation:** Verified authority and manual first-publication review; review material address/identity/management changes; provide report and appeal handling before opening submissions widely.

**Why it matters:** Defines abuse controls, required evidence, operation staffing, and public trust. A phone OTP is not ownership proof.

**Blocks:** Public publication and authority verification. `LIST-01`–`LIST-04`, `AUTH-05`. **Answer:** Pending.

### Q09 — What do Pro and Max cost, and how are they purchased? [P1, may defer paid checkout]

**Question:** Prices/currency/taxes, monthly or annual billing, renewal/cancellation/refund terms, trial or promotional grants, and billing provider/store purchase approach? Do tiers only change quantity or also features?

**Recommendation:** Keep only confirmed quantity entitlements in the first local implementation. Do not invent prices or show a purchasable upgrade until business and app-store requirements are reviewed.

**Why it matters:** Determines receipts, provider webhooks, source-of-truth reconciliation, platform policy, customer support, and billing disputes.

**Blocks:** Paid checkout and automatic paid grants; does not block synthetic entitlement tests. `PLAN-05`. **Answer:** Pending.

## Rental and management operations

### Q10 — Where, for whom, and under whose name will it launch? [P1]

**Question:** Launch country/cities, operating entity, minimum account age, currency, supported languages, timezone, and serviceable managed-property areas? Is Goa confirmed or only an idea?

**Recommendation:** Choose one initial operating geography and currency, explicit age eligibility, and a bounded service area. Do not infer India, Goa, INR, or Asia/Kolkata from earlier planning.

**Why it matters:** Shapes address validation, provider availability, date handling, legal/privacy review, support, and app-store distribution.

**Blocks:** Real onboarding, publication, contracts, and managed-service intake. `AUTH-01`, `LIST-01`, `LIFE-06`, `MOB-08`. **Answer:** Pending.

### Q11 — Who may decide and act for each property? [P1]

**Question:** Can co-owners approve independently, what can a lister/broker do, and what may the owner versus assigned manager do on self-managed and managed homes? Who handles disputes, role assignment, ownership transfer, and staff offboarding?

**Recommendation:** One verified accountable owner/primary lister, explicit scoped collaborators, and separate delegated management authority. Require named approval responsibility rather than inferring authority from a role label.

**Why it matters:** Finalizes the command/access matrix, expense approval, document recipients, and separation of duties.

**Blocks:** Production privileged workflows. `AUTH-05`–`AUTH-06`, `LIFE-06`, `OPS-02`, `FIN-03`. **Answer:** Pending.

### Q12 — How do viewings and applications work? [P1]

**Question:** Who confirms visits, what scheduling/cancellation rules apply, what applicant information is necessary, who reviews, and what consent/explanation/appeal is required? Is there any application fee?

**Recommendation:** Requested visits confirmed by the responsible owner/manager, minimal application fields, human review with recorded reasons, and no fee until expressly approved. No automated eligibility scoring.

**Why it matters:** Sets scheduling conflicts, document collection, applicant communication, and fair-review policy.

**Blocks:** Real viewing/application operations. `LIFE-01`–`LIFE-02`. **Answer:** Pending.

### Q13 — What turns an offer into a reservation and active lease? [P1]

**Question:** Hold duration and expiry, cancellation rules, signer/guarantor requirements, deposit/rent evidence, permitted signing method, required handover checks, and who may verify execution? Is a reservation ever payable?

**Recommendation:** Time-limited hold only on explicit offer acceptance; attach an externally executed, reviewed agreement; activate only after named checks and authorized verification. Do not equate an upload or checkbox with signing.

**Why it matters:** Prevents double leasing, overstated legal status, indefinite holds, and unsafe automatic expiration during execution.

**Blocks:** Reservation/activation implementation. `LIFE-03`–`LIFE-05`. **Answer:** Pending.

### Q14 — Which lifecycle exceptions must launch support? [P1]

**Question:** Renewal/notice periods, early termination, withdrawal of notice, occupant additions/removals, guarantors, ownership changes, management termination, and disputed move-out: who approves, what happens to access, and when may a unit be offered again?

**Recommendation:** Explicit reviewed transitions and linked versioned terms; no automatic lease termination or inventory release when an advertisement or management service ends.

**Why it matters:** Affects allocation conflicts, signed obligations, historical access, handover, and retained documents.

**Blocks:** Affected exception/renewal/closure routes. `LIFE-07`–`LIFE-09`, `OPS-04`. **Answer:** Pending.

### Q15 — What does management promise and charge? [P1, may defer managed service]

**Question:** Services included/excluded, fees/taxes, expense authority, response hours, owner obligations, guarantees (if any), termination/handover terms, and the approved management contract?

**Recommendation:** Explicit coordination scope, disclosed fees, and no rent/occupancy/repair-time guarantee unless the business approves and can fulfill it.

**Why it matters:** A badge must reflect an active agreement and a real operating service, not an advertising tier.

**Blocks:** Managed-service badge, agreements, and staff service promises. `LIFE-06`, `OPS-01`–`OPS-02`. **Answer:** Pending.

## Money, care, and customer protection

### Q16 — How are rent, deposits, and changes calculated? [P1]

**Question:** Due-date convention (including the 29th–31st), proration, rounding, grace/late fees, escalation, utilities, taxes, deposits, deductions, and changes to an existing term?

**Recommendation:** Versioned agreed schedules, integer minor units, explicit currency and property-local dates, no invented late fees or deduction rules. Keep deposit records separate from rent.

**Why it matters:** Generates legally/financially meaningful amounts and affects every statement and dispute.

**Blocks:** Live charge/deposit generation and amendments. `FIN-01`–`FIN-02`, `FIN-05`. **Answer:** Pending.

### Q17 — Who verifies money records and resolves mismatches? [P1]

**Question:** Who can reconcile receipts, allocate partial payments, handle overpayment/credit, approve reversals or deposit deductions, resolve disputes, and confirm owner settlement? What evidence and separation of duties are required?

**Recommendation:** Evidence submission never marks paid; an authorized reconciler posts once. Corrections use reversals with reasons. Keep disputed items visible and do not finalize settlement automatically.

**Why it matters:** Controls fraud, accounting accuracy, permissions, and mistaken claims that money moved.

**Blocks:** Live receipt/deposit/settlement commands. `FIN-03`–`FIN-07`. **Answer:** Pending.

### Q18 — How do repairs and emergencies get approved? [P1]

**Question:** Emergency instructions, service hours, response targets, owner/tenant responsibility, spending thresholds, quote requirements, owner non-response, emergency override authority, and reopen/closure rules?

**Recommendation:** No spending commitment without an approved policy/actor; record exceptions and evidence. An app ticket must not imply emergency dispatch or 24/7 coverage.

**Why it matters:** Determines safety messaging, approval routing, financial responsibility, and operational staffing.

**Blocks:** Live repair approval and emergency messaging. `OPS-01`–`OPS-02`. **Answer:** Pending.

### Q19 — What private information may be collected and retained? [P1]

**Question:** Required documents by purpose, whether any identity checks or minor occupants are supported, lawful basis/consent, who sees what, retention/deletion/legal-hold periods, and account deletion during an active tenancy?

**Recommendation:** Minimize collection, avoid identity scans/minor data by default, share by purpose, and approve category-specific retention with appropriate legal review before real uploads.

**Why it matters:** Determines upload forms, access grants, export/deletion processes, and data risk. No blanket indefinite retention.

**Blocks:** Real sensitive uploads and production privacy lifecycle. `AUTH-07`, `OPS-05`–`OPS-07`, `MOB-06`. **Answer:** Pending.

## Launch and later decisions

### Q20 — What notifications and contact sharing are allowed? [P2]

**Question:** In-app only or push/email/WhatsApp transactional messages too; which events/recipients, quiet hours/language, opt-outs, and may owners/tenants share direct phone numbers? What marketing, if any, is requested?

**Recommendation:** Authoritative in-app inbox with optional generic push. Keep OTP separate from permission to send other WhatsApp/marketing messages. Reveal contact details only under an explicit approved policy.

**Blocks:** External notification delivery and private contact-sharing. `MOB-04`, `LIST-05`. **Answer:** Pending.

### Q21 — What are the legal and public-launch policies? [P2]

**Question:** Approved terms/privacy notice, contracts and consent wording, fraud/escalation/appeal contacts, emergency wording, complaint handling, and refund/cancellation terms for any paid service?

**Recommendation:** Obtain jurisdiction-appropriate review; publish truthful scope/fees. The app records reviewed documents and policy versions rather than generating legal assurances.

**Blocks:** Public launch, real agreements, paid services. `MOB-08`, `LIFE-05`–`LIFE-06`. **Answer:** Pending.

### Q22 — What hosting, providers, and budget are approved? [P2]

**Question:** Dedicated EaseMyLease Supabase organization/project/region and spending ceiling; WhatsApp provider/sender; push or maps provider; developer accounts; who owns and approves each credential or account?

**Recommendation:** Local synthetic development first, then isolated test/production projects with explicit budgets. Leave the unrelated MFC project untouched. Request minimum provider scopes only after approval.

**Blocks:** Provisioning, credentials, live provider calls, store distribution, and domain changes. `MOB-08`–`MOB-09`. **Answer:** Pending.

### Q23 — What operating targets and support coverage are realistic? [P2]

**Question:** Expected users/listings/media volume, supported devices/OS versions, acceptable load/search latency, uptime/support hours, backup recovery point/time objectives, incident owner, and data-restoration responsibilities?

**Recommendation:** Agree measurable pilot targets before load/recovery acceptance; start with a small controlled cohort. Test Storage-object recovery separately from database recovery.

**Blocks:** Production performance/recovery acceptance. `MOB-07`–`MOB-09`. **Answer:** Pending.

### Q24 — Which optional experiences belong in the first release? [P2]

**Question:** Map view/current location, favorites, push, multilingual content, recurring inspections, export reports, e-signing, and advanced dashboards: which are essential now versus later?

**Recommendation:** List-based discovery, core lifecycle, accessible mobile screens, and accurate records first. Treat optional integrations as separately reviewed work, not inferred scope.

**Blocks:** Only the selected optional features; core safety/accessibility does not wait for this answer. `LIST-05`, `OPS-03`, `MOB-01`, `MOB-04`. **Answer:** Pending.

### Q25 — What does each property category support? [P1]

**Question:** Which residential/commercial types launch (whole homes, rooms, offices, shops, warehouses, other)? Can commercial tenants be legal entities, and what authorized-representative evidence is required? Which category-specific fields, permitted-use constraints, area units, lease templates, and currency/date conventions apply?

**Recommendation:** Start with a clearly identified rentable unit, shared inventory safety, and separate residential/commercial forms. Support commercial individual/entity contract parties only after representative authority and required data are agreed. Require explicit commercial duration; allow an editable 11-calendar-month residential default. Avoid invented lock-in, escalation, deposit, or registration norms.

**Why it matters:** Determines inventory granularity, party schema, search/validation, contract terms, and authorization. Residential occupants and commercial signatories are different relationships.

**Blocks:** Category-specific required fields and commercial tenancy activation. `LIST-01`–`LIST-02`, `LIFE-03`–`LIFE-05`, `LIFE-08`. **Answer:** Pending.

### Q26 — What exactly does listing confirmation approve? [P1]

**Question:** Must the OTP be verified at submission or final publication, how long is a proof valid, which edits invalidate it, and do republishing, restoring, ownership transfer, or staff-created listings require a new confirmation? Who may receive it on a co-owned listing?

**Recommendation:** Bind a fresh proof to the verified accountable lister, listing ID, submission action, and material revision. Require reconfirmation for authority/contact/category/term or other approved material changes. Do not let staff reuse their own sign-in OTP as the owner’s confirmation.

**Why it matters:** Prevents a valid code authorizing a different listing, stale terms, or a different person. Separate explicit business choices from cryptographic single-use/expiry safeguards.

**Blocks:** Listing confirmation/publication integration. `AUTH-03`, `LIST-02`. **Answer:** Pending.

## Compact answer sheet

| Group | Answer IDs | Suggested sequence |
| --- | --- | --- |
| Product shape | Q01, Q02, Q03 | Answered above |
| Identity and quota | Q04, Q05, Q06, Q07, Q26 | Before Auth/listing implementation |
| Marketplace and plans | Q08, Q09, Q10, Q25 | Before publication or paid plans |
| Rental responsibilities | Q11, Q12, Q13, Q14, Q15 | Before real rental workflows |
| Money and care | Q16, Q17, Q18 | Before posting or spending approvals |
| Privacy and communication | Q19, Q20, Q21 | Before real users/documents |
| Deployment and optional scope | Q22, Q23, Q24 | Before provisioning/public launch |
