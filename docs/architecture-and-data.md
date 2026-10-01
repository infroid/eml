# Architecture and data design

**Design proposal, 1 October 2026. No infrastructure or schema has been deployed.**

See the [OpenSpec design](../openspec/changes/establish-easemylease-foundation/design.md), [transaction contracts](../openspec/changes/establish-easemylease-foundation/data-and-command-contracts.md), and [decision register](../openspec/changes/establish-easemylease-foundation/business-questions.md) for the current detailed proposal. All unresolved business rules below are gated recommendations.

## 1. Small architecture, strong boundaries

| Layer | Choice | Responsibility |
| --- | --- | --- |
| Mobile | Flutter, Dart, `go_router` | One iOS/Android application with role-aware screens |
| UI state | Feature view models with `ChangeNotifier`/`Listenable`, injected with `provider` | Explicit loading/data/error states, testable commands and small widgets |
| Data access | `supabase_flutter`, typed Dart repositories/models | Authorized reads, controlled mutations, predictable refresh |
| Identity | Supabase Auth with WhatsApp OTP delivery | Identity verification, sessions and recovery; OTP delivery policy enforced server-side |
| Database | Supabase Postgres | Durable records, constraints, RLS, transactional workflows and entitlement enforcement |
| Files | Supabase private Storage | Agreements, receipt evidence, inspection photos and strictly necessary verification documents |
| Server work | A small set of Supabase Edge Functions in Deno/TypeScript and Postgres functions | Auth delivery hook, trusted workflow commands, invitation/notification dispatch |
| Notifications | In-app inbox; FCM via `firebase_messaging` and APNs for iOS when approved/configured | Best-effort push delivery outside the database transaction |

**Flutter/Dart is the chosen mobile stack.** Use one app package targeting Android and iOS only. Flutter's architecture guidance supports separated views/view models and repositories/services, with `go_router` for routing. The proposed lightweight state approach is `ChangeNotifier` plus dependency injection; add extra abstraction only when a feature needs it. Supabase provides a Flutter client and quickstart. [Flutter architecture recommendations](https://docs.flutter.dev/app-architecture/recommendations), [Supabase Flutter guide](https://supabase.com/docs/guides/getting-started/quickstarts/flutter)

Keep authoritative domain rules in Postgres transactions, not distributed across widgets or view models. Use normal RLS-scoped reads and narrowly permitted user edits through the Dart repository layer. Route state transitions, entitlements, role changes, ledger posting, and inventory allocation through authenticated commands. Dart models validate and decode API responses; contract tests track schema changes rather than assuming the Supabase CLI generates Dart models. Do not add an ORM, external job platform, search cluster, or microservices without a demonstrated need.

### Flutter integration boundaries

- **Navigation and state:** `go_router` owns app navigation and role-aware shells. One session repository drives auth redirects; feature view models expose data/error/loading and pending command state. Preserve the intended destination through sign-in, validate it, then recheck server authorization. Dispose subscriptions/view models and clear user-specific state on account switch. A route guard improves UX but never replaces RLS. [Navigation guidance](https://docs.flutter.dev/ui/navigation)
- **Auth and links:** `supabase_flutter` owns the Auth session lifecycle. Typed WhatsApp OTP entry stays inside the app and does not need an auth redirect link. Invitations and future redirect-based recovery need explicit Android App Links/iOS Universal Links or an approved custom scheme, plus exact allowed callbacks. For the SDK's plugin-based link handling, avoid competing with Flutter's default handler; use one link coordinator to route non-auth links and let Supabase process auth callbacks. Test cold/warm start, duplicate callbacks and expired links. Domain association files may use easemylease.in after approval; no web app is required. [Flutter deep links](https://docs.flutter.dev/ui/navigation/deep-linking), [Supabase Flutter link handling](https://github.com/supabase/supabase-flutter/blob/main/packages/supabase_flutter/README.md#deep-links)
- **Media:** use the Flutter-maintained `image_picker` for selecting/capturing photos and `file_selector` for permitted documents. Request only needed platform permissions, recover Android interrupted-picker results, handle cancellation, and clean temporary files. Compression and picker filters do not replace server-side type/size checks or EXIF removal. [Image picker](https://github.com/flutter/packages/tree/main/packages/image_picker/image_picker), [File selector](https://pub.dev/packages/file_selector)
- **Maps:** locality search and list-based discovery work without a map. If a map is approved, `google_maps_flutter` is the straightforward candidate; review billing, terms, app-restricted/API-restricted keys and privacy before enabling it. Public markers stay approximate; precise visit directions require authorization. Current-location permission is optional and never needed to enter a locality manually. [Google Maps Flutter setup](https://developers.google.com/maps/flutter-package/config)
- **Push:** optional `firebase_messaging` uses FCM, with APNs setup for iOS. Firebase would be a delivery transport only; Supabase remains the sole application backend for Auth, data, storage and server workflows. Sending credentials stay in approved server secrets, and Firebase/APNs setup is a separate approval gate. Use in-app notifications if push is unavailable or declined. [FCM Flutter setup](https://firebase.google.com/docs/cloud-messaging/flutter/get-started)

### Trusted command path

1. App sends a named operation, validated payload, expected record version, and idempotency key
2. Edge Function validates the real user JWT, account status and input; identity never comes from an `actor_user_id` supplied by the client
3. The function calls one service-only transactional RPC, passing the authenticated actor identity
4. That transaction rechecks live membership/ownership, assignment, plan entitlement, permitted transition, expected version, and relevant locks/constraints
5. It commits business changes, audit entry, idempotency result, and notification-outbox event together
6. A worker delivers notifications separately. Delivery failure does not undo a lease or post duplicate money records

Privileged RPCs can use `SECURITY INVOKER` with execution granted only to the trusted server role. Revoke default `PUBLIC`, `anon`, and `authenticated` execution; never let the mobile client call privileged RPCs directly. Because the server role bypasses RLS, explicit per-operation authorization inside the transaction is mandatory. Ordinary user reads should keep using the user-scoped client. Current Supabase guidance distinguishes these clients and user-versus-service authentication. [Edge Function authentication](https://supabase.com/docs/guides/functions/auth), [Database functions](https://supabase.com/docs/guides/database/functions)

## 2. WhatsApp confirmation and daily quota

**Confirmed requirements:** WhatsApp OTP for both sign-in and separate listing confirmation, at most 3 per user per day. **Pending Q05:** whether the cap is shared across purposes (recommended), counted event, timezone, failed/unknown-send treatment, and fallback. **Pending Q26:** listing confirmation timing/freshness/material revision policy. Do not implement unresolved defaults.

Supabase remains the OTP and session authority. Its current phone-auth documentation names Twilio/Twilio Verify for native WhatsApp support. However, Twilio's current Verify documentation says WhatsApp requests to India fall back to SMS. Therefore native Twilio Verify is not a suitable default for a WhatsApp-only Indian launch. [Phone login](https://supabase.com/docs/guides/auth/phone-login), [Twilio Verify templates](https://www.twilio.com/docs/verify/verification-templates#whatsapp-authentication-templates)

Recommended sign-in delivery path: a Supabase **Send SMS HTTP Auth Hook** replaces normal delivery and sends the generated OTP through Twilio Programmable Messaging with an approved WhatsApp authentication template, or another explicitly approved WhatsApp provider such as Meta Cloud API. Do not confuse Programmable Messaging with Twilio Verify. The sign-in hook and separate listing-challenge dispatcher must call the same approved atomic budget service. The hook is the sign-in quota boundary: a frontend-only counter, or an Edge wrapper around a publicly callable Auth endpoint, would be bypassable. [Send SMS Auth Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook), [Twilio authentication templates](https://www.twilio.com/docs/content/whatsappauthentication)

For the custom-hook design, the Flutter client uses `signInWithOtp(phone: ...)` with the default phone channel and `verifyOTP(..., type: OtpType.sms)`; the hook supplies the WhatsApp transport. Do not assume `OtpChannel.whatsapp` works with an arbitrary custom provider. The UI truthfully says WhatsApp, and must never silently switch to SMS. [Dart OTP request](https://supabase.com/docs/reference/dart/auth-signinwithotp), [Dart OTP verification](https://supabase.com/docs/reference/dart/auth-verifyotp)

For listing confirmation, use a separate authenticated action challenge bound to actor, verified phone, purpose, listing ID, material revision, expiry, and one-time use. Generate its code securely on the server, persist only a keyed digest and attempt state, and verify it without creating an Auth session. Do not reuse a sign-in OTP/session as proof. Both dispatch paths follow Q05; the detailed contract is in OpenSpec.

Proposed sign-in implementation contract (pending Q04/Q05):

- Verify raw-body Standard Webhooks signature and timestamp before acting; never log the raw hook body because it contains the OTP. Obtain account/phone from the trusted Auth event, not client metadata
- Validate the actual deployed hook payload. Use the actual target `sms.phone` when supplied; do not blindly use `user.phone` for phone changes or MFA. Leave phone-change/MFA routes disabled until their payload and quota behavior are tested
- Normalize phone numbers to E.164. Use a protected canonical account/person key and a keyed digest of the phone to correlate pre-sign-in and account-recreation attempts. Store the phone only where operationally necessary; do not log it
- Serialize one atomic check-and-reserve operation over the approved account/phone budget keys. A shared three-per-day budget across sign-in/listing is recommended but pending Q05. Canonical person mapping can join already-established accounts under Q04; independent device/IP velocity limits add protection
- Persist reservations in the HTTP hook's separate database transaction. Do not require an `auth.users` foreign key or lock a just-created Auth row: a signup transaction may still be uncommitted and may roll back after delivery failure. Keep quota keys durable enough to cover account recreation, under an approved retention policy
- The day boundary is server-calculated in the timezone approved by Q05. Asia/Kolkata is only a candidate if that launch policy is selected. Return a safe reset time; device clock/timezone changes cannot reset usage
- Reserve a slot before provider delivery. A new resend consumes another slot. A retry of the identical verified delivery event reuses its existing reservation and outcome
- Do not deduplicate using `webhook-id` alone: the current Auth source regenerates that ID during retries. Prefer stable signed payload `metadata.uuid` with a keyed payload digest; validate that contract against the deployed version. If absent, a keyed digest of the exact signed body can identify the retry without storing the body. Retain received webhook IDs only for replay auditing
- Conservatively count a failed or ambiguous dispatch against the cap. Do not auto-refund a slot after a timeout, because the provider may have accepted the message. The final failure policy is a product decision
- Keep a delivery state machine: reserved → dispatching → accepted / failed / unknown. Store a provider correlation ID and safe error code, not OTP content
- Do not blindly resend an unknown provider outcome. Reconcile it or show a retry-later response; never issue a second provider send while pretending it is the first. The HTTP hook has a short execution budget, documented at about five seconds, so set strict provider timeouts and test failure recovery
- Enforce the same policy on signup, login, resend, phone change, reauthentication and recovery routes that can send an OTP. Disable production test OTPs/autoconfirm and any unsupported alternate route that could bypass the hook. Phone MFA remains off unless separately designed; do not leave Twilio Verify configured as a placeholder provider under a custom-hook MFA design
- Add resend cooldown and verification-attempt limits as well as the daily cap. Return generic errors for unknown accounts to reduce phone enumeration
- Never store, log, or custom-validate a Supabase sign-in OTP. Follow configured Supabase verification. The separate listing-purpose challenge uses its own protected keyed digest/attempt/expiry contract; no plaintext code is retained or logged

One verified phone/account is only an operational proxy for one person. Multiple phones can belong to one human, and phones can be recycled. Avoid claiming perfect person-level enforcement without a stronger identity policy. Phone changes, shared phones and account recovery require a documented safe process. Creating multiple accounts must not be an intended way around listing entitlements or daily confirmation limits.

Provider onboarding, sender approval, authentication templates, credentials, message charges, delivery consent, and persistent access require separate setup/approval. No provider has been provisioned by this plan.

The retry and payload details above were checked against current Supabase Auth source, not assumed from the simplified public example. They require deployed-version integration tests. [HTTP retry implementation](https://github.com/supabase/auth/blob/ce9a8eee0cc042be8c7a42981a7ddae631e41d91/internal/hooks/hookshttp/hookshttp.go#L125-L155), [Hook metadata](https://github.com/supabase/auth/blob/ce9a8eee0cc042be8c7a42981a7ddae631e41d91/internal/hooks/v0hooks/v0hooks.go#L38-L54), [Auth hook limits](https://supabase.com/docs/guides/auth/auth-hooks)

## 3. Conceptual data model

Residential and commercial flows are distinct. Residential term input starts at an editable 11 calendar months; commercial requires explicit lister terms pending an approved template. No legal standard/exemption is inferred. Accepted category/terms are snapshotted into the lease; listing edits never alter execution history. Coordination-only financial records do not collect/hold/transfer/refund funds or pay owners.

Use UUID primary keys, foreign keys, `created_at`/`updated_at` timestamps, and record versions on editable workflow roots. Business timestamps use `timestamptz`; lease and billing boundaries use explicit local `date` values. Monetary amounts are nonnegative integer minor units with an explicit currency; corrections use typed reversal entries, not floating-point subtraction.

| Area | Records and important fields |
| --- | --- |
| Identity | `profiles` (Auth user FK, display/contact preferences, account status); `person_accounts` (canonical internal identity, linked Auth user, verified-contact reference) |
| Operations access | `organizations`; `staff_memberships` (user, org, role, status); `property_assignments` (staff, property, effective dates); `invitations` (purpose, scope, target, expiry, accepted/revoked state, hashed token) |
| Plans | `plan_definitions` (free=1, pro=5, max=25); `entitlements` (canonical person, plan, status, effective interval, trusted source); `entitlement_events` (append-only changes) |
| Property | `properties` (org where managed, private address, owner-managed/managed status); `property_owners` (property, canonical person, verified authority, active dates); `units` (property, stable unit identity, type, active state) |
| Listing | `listings` (unit, residential/commercial category, primary lister, quota owner, state, public details, editable term input, rent/deposit proposal, availability, revision); `listing_media` (sanitized asset references); `listing_reviews` and `listing_reports` |
| Management service | `management_agreements` (property, dates, status, responsible operator, terms/document version); `management_requests` (owner, property, review state) |
| Demand | `viewings` (listing, applicant, slot, state, responsible actor); `applications` (listing, applicant, desired dates, state, review version); `application_parties` (invited adult participants and consent) |
| Occupancy | `leases` (unit, category snapshot, contractual parties, term dates, status, signed terms/version); commercial entity/representative relationships are distinct and gated by Q25; `lease_parties` (user/person, role, access dates); `occupants` (only necessary contact/occupancy details); `unit_allocations` (unit, date range, hold/lease type, source, blocking state, hold expiry) |
| Financial records | `rent_schedules` (lease, effective period, amount, due rule); `charges` (lease, kind, period, due date, amount, currency); `receipt_submissions` (unverified evidence); `receipts` (verified external receipt); `receipt_allocations` (receipt → charge); `deposit_entries` (collection/deduction/refund/reversal); `expense_records`; `owner_settlement_records` |
| Property care | `maintenance_requests` (property/unit/lease, reporter, category, urgency, state); `request_updates` (separate shared/staff-only visibility); `expense_approvals`; `inspections`; `inspection_items` (condition, readings, inventory, evidence) |
| Documents | `documents` (private bucket/path, hash, MIME, size, category, owner/uploader, state, retention deadline); typed association tables such as `lease_documents`, `application_documents`, `inspection_documents`; `document_access_grants` only where needed |
| Reliability | `idempotency_records`; `audit_events`; `outbox_events`; `notifications`; `device_tokens`; `otp_daily_usage`; `otp_delivery_attempts`; `consent_records`; `deletion_requests` |

These are logical entities, not a requirement to create every table before the first screen. Add each group with its feature, tests and policies. Avoid an untyped universal `entity_type/entity_id` foreign key for security-sensitive associations; use actual foreign keys or rigorously constrained typed links.

### Core database invariants

1. Each unit belongs to exactly one property. Each record that carries both property and unit/lease IDs must use composite references or equivalent checks to prevent cross-property reassignment
2. A primary lister is a verified person/account, not an arbitrary string. Listing collaborators do not change which person's quota is charged
3. Inventory is a stable rentable unit shared by both categories. Exact subtypes/granularity and duplicate-listing rules are pending Q06/Q25; duplicate-property review supplements database keys because text addresses alone cannot prove uniqueness
4. Positive duration and amount checks; agreed currency is immutable for a posted obligation. A person cannot create their own staff role, entitlement, ownership verification, or managed-service badge
5. Unique original rent generation key per lease, charge kind and billing period, with the selected schedule version recorded as provenance. Non-overlapping schedule effective ranges and explicit reversal/adjustment rules prevent changing versions from generating the same rent twice
6. Receipt allocation totals cannot exceed the verified receipt or outstanding eligible charges, unless the explicitly approved overpayment-credit policy supports it. Lock involved rows; all allocations and reversals are transactional
7. Deposit movements, expenses and owner-settlement records are distinct from rent allocations. A record of a refund is not a refund instruction
8. Posted financial records and executed terms are immutable to app users; corrections require a linked reversal/new version, reason and audit event
9. Staff/owner authority is checked at action time. Ownership or management changes never rewrite prior history or silently disclose old tenants' documents to the new owner

### Listing quota transactions

Lock the canonical person's quota/entitlement row before counting or allocating slots. Every create, duplicate, restore, ownership transfer, staff-on-behalf action and entitlement change must use the same enforcement path. A count followed by an unlocked insert is unsafe under concurrent requests.

Proposed counted listing states are draft, submitted, published, paused and rejected; reserved/occupied availability is derived from allocations and does not independently release or consume a slot. Archived records are historical and excluded. There is no ordinary app hard-delete path. Archiving withdraws discovery and preserves property, application, lease, audit and finance history; restoring must pass the current limit. Published visibility is derived from a valid entitlement and permitted state, not a client boolean.

On downgrade/expiry, determine the retained listing set and archive surplus listings transactionally so current counted listings fit the new cap. Ask owners to choose ahead of a scheduled downgrade; approve a deterministic fallback before launch. Archiving the advertisement must not terminate its lease or erase records. Do not silently grandfather an unlimited active inventory. The UI can still show archived histories separately.

Plan edits are trusted administrative operations. Until pricing and payment integration are approved, there is no self-service paid upgrade or claim that a subscription was purchased. A future billing webhook must be signature-verified, idempotent, and reconciled against the provider before granting an entitlement.

### Prevent double leasing

Use one `unit_allocations` table for reservations and leases, with a Postgres range exclusion constraint on `unit_id` and an overlapping `daterange` for blocking rows. A shared table prevents a hold in one table and a lease in another from conflicting undetected. Use half-open ranges `[start_date, end_date_exclusive)`; the UI must clearly translate any contract's inclusive final date. A renewal starting at the prior exclusive end is adjacent, not overlapping. Postgres documents exclusion constraints for this type of non-overlap rule. [Range constraints](https://www.postgresql.org/docs/current/rangetypes.html#RANGETYPES-CONSTRAINT)

Do not put `now()` into the partial constraint predicate. A transaction expires stale holds while locking the unit, then creates/converts its allocation; a scheduled sweep provides cleanup, not the only correctness guarantee. Convert a hold to a lease atomically. Handle expiry versus acceptance and renewal versus another applicant as concurrency tests. Occupancy can outlast an advertisement; archiving a listing does not release a signed tenancy allocation.

## 4. State transitions

- Listing: draft → submitted → published; submitted → rejected; published ↔ paused; eligible states → archived; restore → draft with quota check. Reserved/occupied availability is derived from allocations; managed status is separate from listing state
- Application: draft → submitted → needs_information → submitted → approved/rejected/withdrawn. Approved → converted/expired; approval is not occupancy
- Lease: draft → awaiting_execution → ready_for_move_in → active → notice_given → closed; eligible pre-activation states → cancelled. Renewal is a linked successor term
- Maintenance: open → triaged → awaiting_approval/scheduled → in_progress → resolved → closed; resolved/closed → reopened with a reason
- Receipt submission: submitted → verified/rejected/needs_information. Verified posting occurs once; later corrections use reversals

Each transition has an allowlisted actor, required fields, expected prior state/version, business guards and a human-readable audit reason. Illegal transitions fail on the server even if an old mobile version shows a button. Status names are proposed and must be finalized with the workflow, not scattered as arbitrary client strings.

## 5. Access and privacy

### Database rules

- Explicit least-privilege grants **and** RLS on every API-exposed table. Configure grants, policies and constraints in the same migration; do not assume new tables are automatically exposed
- Authorize through live canonical identity, verified property ownership, lease participation, staff memberships and assignments. Never use user-editable JWT `user_metadata` or a role chosen during signup. Token claims alone are insufficient for immediate role revocation
- An `authenticated` role alone is not authorization. Each policy restricts the actual row; update policies include `USING` and `WITH CHECK`. Protect sensitive columns with grants or transaction-only writes
- Prefer invoker functions. If a private authorization helper genuinely needs elevated privileges to avoid recursive membership RLS, isolate it in an unexposed schema, restrict execution, fix its search path and explicitly check the caller. Do not add `SECURITY DEFINER` to mask permission errors
- Views used for authorized detail should be `security_invoker`. For public discovery, use a separate sanitized listing projection with an explicit published-row policy; never grant anonymous access to private property/owner tables
- Separate public description/photos from private address, contact, documents and staff notes. Public photos must be intentionally published, stripped of EXIF/location details, and free of IDs or occupant information
- Inactivate accounts/memberships for immediate denial of sensitive operations and revoke sessions. Deleting an Auth user alone does not guarantee existing access tokens stop working immediately

These rules reflect Supabase's documented RLS pitfalls; exact policies still require executable tests. [RLS guide](https://supabase.com/docs/guides/database/postgres/row-level-security), [API security](https://supabase.com/docs/guides/api/securing-your-api)

### Access matrix to test

| Record | Applicant / tenant | Owner | Assigned staff | Administrator |
| --- | --- | --- | --- | --- |
| Published listing | Sanitized read | Edit own draft through approved commands | Moderate/operate assigned scope | Moderate organization scope |
| Application | Own application; each adult controls own sensitive uploads | Necessary application information for own self-managed listing | Assigned managed-property review | Limited to authorized review purpose |
| Lease and dues | Own contractual records | Their property and permitted financial summary | Assigned property | Authorized organization scope |
| Identity verification documents | Own documents | No automatic access | Explicit review need only | No casual access; elevated access logged |
| Maintenance / inspection | Own tenancy and intended shared evidence | Own property, appropriately redacted | Assigned property | Authorized scope |
| Plans / OTP counters | Own plan and safe remaining-count response | Same | No general editing | Trusted plan operations; no OTP values |
| Audit / staff notes | Selected visible timeline only | Selected visible timeline only | Assigned operational subset | Full authorized audit, excluding secrets |

Invitation acceptance binds a verified authenticated account to an exact intended scope, not to whatever role the recipient requests. Invitations expire, are single-use and revocable. Bootstrap the first administrator through a separately approved operator process; never via a public signup field or hard-coded secret in the app.

### File and device rules

- Agreements, receipts, inspections and identity evidence use private buckets. For revocation-sensitive documents, require live-authorized serving with verified cache behavior and test warm caches after revocation. Signed URLs are bearer access; short expiry alone does not purge CDN caches. Already downloaded copies cannot be recalled; do not delete shared contractual evidence just to revoke one user. Exclude URLs from logs/notifications. [Storage access model](https://supabase.com/docs/guides/storage/buckets/fundamentals), [Smart CDN](https://supabase.com/docs/guides/storage/cdn/smart-cdn)
- Storage policies must verify an authorized document association, bucket and path. Folder names or knowing a UUID are not sufficient access control
- Upload to a pending/quarantine state; validate allowed types and size, verify content, remove image EXIF, and define a scanning/review strategy before sharing uploaded documents. No active HTML uploads or arbitrary executable content
- Finalize metadata only after successful upload. Clean orphaned pending files using a retention job; never expose partly uploaded documents. Avoid overwrite/upsert for executed documents; new versions get new paths
- Do not collect Aadhaar numbers, bank account credentials, or full identity scans by default. Confirm the specific lawful need, permitted substitute, recipient access and minimum retention first. No real identity documents in development fixtures
- Define category-level retention, deletion, legal-hold and dispute rules before launch. Account deletion must handle active contracts and required financial retention without retaining unrelated data indefinitely
- Keep Auth sessions and pending PKCE verifiers in a tested secure native storage adapter. Current `supabase_flutter` documents `AuthAsyncStorage` customization; its default preferences storage is not the desired credential store. Use `flutter_secure_storage` through that adapter, with reviewed iOS Keychain/Android secure-storage configuration. Test real session sizes, rotation, locked-device errors, reinstall, backup restore and logout; never silently fall back to plaintext. Confirm the exact API against the pinned SDK before coding. [Supabase custom storage](https://github.com/supabase/supabase-flutter/blob/main/packages/supabase_flutter/README.md#custom-session-storage), [Secure storage package](https://pub.dev/packages/flutter_secure_storage)
- Clear user caches and device-notification bindings on sign-out/account switch. Avoid persistent local copies of identity documents. Use generic lock-screen notification content
- Only project URL and publishable key belong in the mobile bundle. Secret/service keys, provider credentials, database passwords and signing secrets remain server-side, outside source control

## 6. Reliability and operation

- **Retries:** a unique `(actor, operation, idempotency_key)` records payload hash and committed result. A changed payload with the same key is rejected; a timeout retry returns the original result
- **Concurrency:** row locks plus database constraints arbitrate quota, inventory, financial posting and role changes; optimistic versions catch stale edits
- **Jobs:** rent-generation and reminder jobs use stable unique business keys and bounded retries. Outbox events record attempts/next retry and dead-letter state; users can still see the correct in-app record if push fails
- **Push:** register device tokens only with permission, handle FCM token refresh, remove invalid ones and recheck event authorization before delivery. Resolve notification taps through the same authorized Flutter routing flow for foreground, background and terminated app states. Provider acceptance is not proof of handset delivery. [Flutter message handling](https://firebase.google.com/docs/cloud-messaging/flutter/receive-messages)
- **Offline:** cache low-sensitivity reads only. Save non-sensitive form drafts where appropriate; do not show offline approvals or payments as committed
- **Monitoring:** request IDs, sanitized error codes, job lag, OTP quota/provider failure rates, mutation failures and audit coverage. Exclude OTPs, JWTs, full phones, document contents and signed URLs from logs
- **Recovery:** choose backup/restore targets and test them. Database backups do not include Storage file bytes, so document-object backup/recovery needs its own approved plan. [Supabase backups](https://supabase.com/docs/guides/platform/backups)
- **Isolation:** use a dedicated EaseMyLease Supabase project. Prefer local development first; provision separate hosted test/production environments only after cost approval. Never use an unrelated project's users, tables, credentials or storage
- **Performance:** index foreign keys and policy predicates; start with owner/person, property, lease, due-date/status and outbox-next-attempt indexes. Paginate lists and evaluate representative query plans under RLS

## 7. Current platform changes reviewed

The [Supabase changelog](https://supabase.com/changelog) and current official guides were reviewed on 1 October 2026. Recheck before implementation:

- **Explicit API grants:** new-project defaults changed; table visibility needs a deliberate grant independently of RLS. Include positive and negative API-access tests. [Change details](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically)
- **Postgres update:** the September release includes extension/index caveats. Planned UUID/date-range exclusion indexes do not use the affected floating-point `NaN` pattern, but inspect the selected project's actual engine/extensions before migration. [Release details](https://supabase.com/changelog/postgres-15-19-17-11-breaking-changes)
- **Extension versions:** hosted Supabase ignores explicit version clauses for extension creation/update; use its supported default and verify it. This is separate from pinning application dependencies. [Change details](https://supabase.com/changelog/extension-version-pinning-ignored)
- **Managed schemas:** do not place app objects in `auth`, `storage`, or `realtime`; use documented APIs and supported policy hooks. [Realtime restriction](https://supabase.com/changelog/realtime-schema-locked-down-against-modification)

No project capacity, service price, sender approval, production delivery SLA, or legal suitability is guaranteed by this architecture. Those are deployment decisions to verify separately.

