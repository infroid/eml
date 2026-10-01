# Product plan

See the [proposed OpenSpec change](../openspec/changes/establish-easemylease-foundation/proposal.md) and [decision register](../openspec/changes/establish-easemylease-foundation/business-questions.md) for current normative proposals and implementation gates. This narrative is planning context, not approval of unanswered choices.

## 1. Purpose and operating model

EaseMyLease should make a managed rental understandable from both sides: tenants know what happens next, owners know what is happening to their property, and staff can complete the work from their phones.

The app combines a rental marketplace with an optional managed-rental service. Anyone may submit a property listing within their plan limit. Every listing clearly identifies whether the owner handles it directly or EaseMyLease manages it under an approved arrangement. The managed service connects acquisition, occupancy, care, and closure of that relationship; an ordinary listing does not imply that service or its promises.

[Nestaway's owner service page](https://app.nestaway.com/welcome/owner) describes owner intake, an agreed service arrangement, tenant visits and move-in, maintenance, and documentation. Those activities support the managed-rental model used here. EaseMyLease's prices, service promises, guarantees, contracts, and brand must be independently defined; competitor claims are not product commitments.

### Confirmed choices and remaining assumptions

- Confirmed: clearly separate residential and commercial listing/discovery flows; an editable 11-calendar-month residential default; listers may specify terms. No commercial legal duration is invented; explicit term input is required pending an approved template
- Confirmed: optional management is coordination only, with no rent/deposit custody, collection, refund execution, or owner payout
- Pending Q25: subtypes, whole-unit/room/bed granularity, commercial entity tenants and representative authority. Holiday/nightly stays are not included
- A single EaseMyLease operating team, with many independent owners and properties
- Owners create and maintain their own listings; proposed moderation requires verification/review before first publication. Staff verify the managed-service badge separately
- Currency, launch geography, property-local dates/timezone, and daily quota timezone are pending Q05/Q10; INR/Asia/Kolkata are suggestions only, not defaults to implement
- Residential lease parties/occupants and commercial entity parties/representatives are distinct. Financial liability and signing authority come from approved contracts/evidence, not app membership; Q19/Q25 gate their detailed rules
- Owners may list directly or request management; owners of staff-onboarded homes are invited to a verified account

### Confirmed plan and confirmation requirements

- Free permits a maximum of **1** listing per person
- Pro permits a maximum of **5** listings per person
- Max permits a maximum of **25** listings per person
- WhatsApp OTP is required for **both sign-in and listing confirmation**, limited to **3 per user per day**; cross-purpose sharing and counted-event semantics remain pending Q05

These are server-side entitlements, never a client-only counter. There is no approved subscription price, trial, annual discount, or payment provider yet. Do not invent one.

Proposed counting policy: every non-archived listing consumes one slot, including draft, awaiting review, published, and paused; reserved/occupied availability labels derive from the separate rental allocation and do not create a second lease state. Rejected listings continue to count until archived. Edits and renewals of the same listing do not consume another slot. Archiving removes a home from discovery and releases its slot; restoring it must reacquire a slot. A deleted/restored account, a new device, role switch, or extra property collaborator cannot reset the same person's allowance. Creating another listing for the same unit must not evade a reservation or active lease.

On a downgrade or entitlement expiry, preserve tenancy history and access. Proposed policy: ask the owner to select the listings they keep before the change; archive surplus advertisements transactionally when the lower cap takes effect, without deleting data or cancelling leases. Approve a deterministic fallback if they make no choice. Archived histories remain accessible, but restoring one requires an available slot. These counting and downgrade rules need product approval before coding.

Confirmed OTP purposes are account sign-in and separate listing confirmation. A login session/code cannot serve as listing proof. The proposed listing challenge binds the accountable lister, verified target phone, purpose, listing, revision, expiry, and single-use consumption. Q26 decides when confirmation occurs, freshness, and material-edit reconfirmation. Q05 decides whether one three-per-day budget is shared (recommended), what counts, the server timezone, failed/unknown delivery treatment, and any fallback. Q04 decides account/phone recovery and identity semantics. No unresolved recommendation is a production default.

### Explicit exclusions

- Web app, admin website, separate staff app, or independently hosted API server
- Nightly stays, hotel-style booking, dynamic nightly pricing, travel-platform synchronization, or tourism operations
- Direct payment collection, wallet, escrow, auto-debit, bank transfers, automated owner payouts, or refund execution
- Guaranteed rents, automated legal compliance, automated tenant eligibility decisions, and unreviewed contract generation
- Vendor marketplace, full chat platform, accounting ERP, AI screening, and room/bed-level leasing

These can be separately evaluated later. Room/bed inventory especially requires a different exclusivity model; do not mix it into whole-home leasing without designing it.

## 2. People and access

| Person | Core jobs | Access boundary |
| --- | --- | --- |
| Prospective tenant | Browse published homes, request a visit, apply, track progress | Published listing fields plus their own activity |
| Tenant / lease party | See tenancy, dues, receipts and relevant documents; report issues; request renewal or move-out | Only their own applications and lease relationships; no unrelated identity documents |
| Owner / lister | List homes within their plan; respond to inquiries/applications; request management; see their properties, occupancy, permitted documents and statements; approve designated expenses | Only verified relationships and explicitly shared records; self-managed homes do not grant access to staff-only workflows |
| Property manager | Onboard assigned homes, handle visits/applications, manage leases, inspections and maintenance | Assigned properties and operational records needed for the job |
| Administrator | Invite staff, assign properties, manage policies, approve sensitive corrections and review audit history | Organization scope, with additional verification for privileged actions |

One person may be both an owner and a tenant. The account menu can switch views, but that selector never grants a permission. Staff roles and property assignments are server-managed.

## 3. Simple mobile navigation

One Flutter/Dart app serves iOS and Android. Keep primary navigation small and reveal actions in context; framework selection does not change the roles, plan allowances, or server-enforced confirmation policy.

- **Tenant:** Homes · My Home · Requests · Account. Before move-in, My Home shows viewings and applications; afterward it shows the active tenancy and next action
- **Owner:** Overview · Properties · Requests · Account. Overview shows occupancy, recorded collections, pending approvals, and documents needing attention
- **Staff:** Today · Properties · Work · Account. Today prioritizes visits, move-ins, overdue reconciliations, urgent repairs, and expiring leases. Work contains applications, maintenance, and inspections
- Notifications live in a common inbox; administrators reach team and policy settings through Account

Use one reusable property detail, lease detail, document viewer, timeline, and task card rather than duplicate screens per role. All screens need loading, empty, permission-lost, offline, and error states. Support accessible text sizing, screen-reader labels, adequate touch targets, and image alternatives.

## 4. Core journeys

### A. Onboard and publish a property

1. A verified owner creates a listing; the server checks and reserves a plan slot atomically. Staff may enter a home on the verified owner's behalf, using that owner's allowance
2. Select residential or commercial; collect approved category-specific fields, authority-to-list evidence, term, rent/deposit proposal, amenities, photos, and availability. Preserve the editable 11-month residential default; commercial terms require explicit input until an approved template exists
3. Complete separate revision-bound WhatsApp listing confirmation at the approved policy point, preview the public listing, and submit it for verification/review. Publish only approved, sanitized fields; show owner-managed or EaseMyLease-managed status accurately
4. If the owner requests professional management, separately verify authority to manage, inspect the home, agree responsibilities, and record the management agreement, dates, and staff assignment
5. Pause or withdraw the listing when unavailable, under repair, or no longer managed

Do not expose owner phone numbers, exact unit/access instructions, identity documents, or current occupant information in discovery. Exact visit instructions are shared only with an authorized confirmed visitor. A managed badge and staff management actions require an active management agreement; self-listed homes do not.

### B. Discover, view, and apply

1. Browse by locality, rent range, home type, furnishing, and desired availability date
2. Open photos, charges disclosed by category, amenities, rules, and management contact route
3. Request a viewing slot; the self-managing owner or assigned staff confirm, reschedule, complete, cancel, or mark no-show
4. Submit a rental application with consent for the stated review purpose. Request sensitive documents only when necessary
5. The responsible owner or staff member reviews, requests clarification, approves, or rejects with an internal reason and an appropriate applicant-facing explanation

An application is not a confirmed lease, and approval alone does not reserve a property. Offer acceptance enters a time-limited reservation transaction. Concurrent attempts must return a clear unavailable response. If a listing is withdrawn, show the changed status and allow staff to contact affected applicants through approved channels.

### C. Prepare lease and move in

For a managed property, assigned staff operate the following workflow. For a self-managed property, its verified owner performs only the owner-authorized equivalent actions; the app clearly states that EaseMyLease is not managing that tenancy. Restricted staff verification and legal/financial responsibilities are not implied by a listing subscription.

1. Staff issue an offer with dates, rent, deposit, due-day rule, included services, and disclosed fees
2. On acceptance, create a reservation and lease draft atomically; record expiry and next steps
3. Invite each required contractual party or verified commercial representative under the approved category policy. Residential occupants are separate from liable parties. A primary applicant cannot sign or consent for another adult/entity without verified authority
4. Attach the reviewed, externally executed agreement and required acknowledgments; electronic signing is a later integration decision
5. Staff verify lease execution, deposit/rent evidence as required by policy, and the handover checklist
6. Complete the move-in condition record, photos, meter readings, inventory, and keys/access handover; activate the tenancy

Do not treat an uploaded document or checked box as proof of legal execution. Record who verified it and when. Cancelled or expired reservations release inventory; a lease already in execution requires explicit staff review rather than automatic expiry.

### D. Manage rent and deposits

- Generate agreed rent obligations with clear period, due date, amount, currency, and breakdown
- Tenants submit evidence of a payment made through a separately agreed method; a submitted receipt stays **unverified** until staff reconcile it
- Authorized staff record externally received funds and allocate those informational receipts to dues. Show unpaid, partly paid, settled, and disputed states derived from the ledger
- Keep deposit records separate from rent. Record externally completed collection, approved deductions, and refunds made elsewhere, with evidence and approval
- Owner summaries distinguish billed rent, verified collections, expenses, and recorded settlements; they never imply cash has been transferred
- Correct mistakes by reversal and replacement, preserving history. Never overwrite a posted receipt or silently change a signed lease's amount

Decide proration, due days beyond month length, partial payments, overpayments, late fees, and deposit deductions before implementation. No invented fee defaults. A pending dispute remains visible and prevents an automatic final settlement.

### E. Maintain and inspect the home

1. Tenant or authorized staff opens a request with category, description, preferred access time, and optional photos
2. Staff triage urgency, responsibility, expected cost, and assignment
3. Request owner approval when the agreed threshold/policy requires it; keep a record of approval before committing expenditure
4. Record attendance, work, cost evidence, and completion photos
5. Tenant can acknowledge resolution or reopen the issue; closure records remain visible to relevant parties

An emergency screen must give the operator's approved emergency instructions. It must not promise 24/7 response or imply that sending an app ticket dispatches emergency help. Repair vendors are contact records initially, not app users with broad property access.

### F. Renew, move out, and close

1. Remind authorized parties before the lease's review/notice dates
2. Tenant requests renewal or gives notice; staff confirm contractual dates and any policy consequences
3. Renewal creates a new linked agreement/term and rechecks unit exclusivity
4. Move-out inspection compares move-in evidence and records condition, keys, readings, and proposed charges
5. Parties review any disputed items; authorized staff record the final settlement and any externally completed refund
6. Close the lease, end current occupancy rights, retain permitted historical access, and reopen inventory only after turnover checks

Early termination, withdrawal of notice, occupant changes, ownership changes, and management-agreement termination need explicit transitions with reasons. Ending management must trigger a handover review, not disappear a current tenant's records.

## 5. Minimum operational behavior

- In-app notification inbox is authoritative; push is a best-effort prompt to open the app
- Notify only the people entitled to the underlying item; a lock-screen notification contains no identity document, balance, or private address
- User-visible timelines identify actor, action, and time; sensitive staff notes remain separate from tenant-visible text
- Display last refreshed time when showing cached data. Require an online server acknowledgment for approvals, reservations, lease activation, and financial posting
- Support cancel/back, double-tap, retry after timeout, expired invitations, changed permissions, and interrupted uploads
- Search is a filter over the authorized dataset; search results and aggregate counts must not leak another owner's or tenant's records
- Help, privacy information, consent history, account deletion request, and sign-out are reachable in Account
- Listing report/block controls and a staff moderation queue are necessary for open listings. Define prohibited content, fraud escalation, appeals, duplicate-home review, and contact-sharing consent before public launch

## 6. What success looks like

Track operational outcomes, not vanity totals: time from approved home to first viewing, application turnaround, occupancy status, verified rent collection completeness, maintenance resolution time, and unresolved move-out disputes. Define each calculation before dashboard implementation. Do not put applicant personal data in analytics events.

The product is ready for a controlled real-world rollout only when an owner, tenant, and staff member can complete the entire managed-rental lifecycle and the security and recovery gates in the roadmap pass.

