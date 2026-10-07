# Architecture and data overview

**Reconciled 7 October 2026; no implementation or infrastructure deployed.** The detailed contracts are [OpenSpec design](../openspec/changes/establish-easemylease-foundation/design.md), [data/commands](../openspec/changes/establish-easemylease-foundation/data-and-command-contracts.md), and [access/test matrix](../openspec/changes/establish-easemylease-foundation/access-and-test-matrix.md).

## Architecture

Two Flutter/Dart iOS/Android apps, proposed `apps/customer` and `apps/staff`, share typed domain/data/design packages and one Supabase application backend. Auth, Postgres, private Storage and small Edge Functions remain authoritative. No web/admin website, independent custom backend, or shared broker-team workspace. Both app identities require approved passkey/platform association setup; reusable code does not grant cross-role access.

Use authenticated RLS reads and narrowly allowed edits. Consequential commands verify real actor identity and current account/PIN/property scope, then execute one transaction with expected versions, database constraints/locks, audit, idempotency result and outbox. Replay checks precede expected-version checks after current authorization. Client user IDs, roles, plans, payment results and biometric booleans are untrusted.

## Critical contracts

- **Passkeys:** Supabase Auth verifies identity; application action proofs bind account/purpose/listing/revision, expire and consume once. Current experimental passkey support and preferred UV default require T01 server-required verification/bypass tests. OS PIN/passcode fallback is approved; a local prompt is not backend proof
- **Social setup and OTP:** Google/Apple session before phone entry; authenticated phone verification binds to that same EML/Auth account. Dual atomic account-day and phone-day caps of 3 reset at midnight Asia/Kolkata. All admitted new attempts count, including failed/unknown sends, without refunds. Signed hook plus server-owned setup intents enforce both counters on direct routes, deduplicate retries and prevent extra sends. Provider/phone switching creates no new allowance; returning users may choose social or passkey login; sensitive actions still need passkey proof
- **Recovery:** distinct purpose-restricted cases/documents; central review with approved tenant/lister and incident-specific evidence. Secure session/credential replacement must be tested; document possession alone does not transfer accounts
- **Listings:** approved and proposed content revisions separate from immediately editable price/availability. Publication requires manual approval/action proof/declaration/quota. Public society/floor projection excludes private unit/contact/evidence
- **Quota:** all non-archived listings share one account cap. Create/restore/downgrade use the same quota lock. Paid-end deterministic newest-created retention disables surplus with history preserved; technical system-archive mapping retains the approved rule
- **Viewing:** recurrence/date exceptions/default 30-minute adjustable slots, shared selection and WhatsApp handoff. No exclusive booking/allocation table or final booking status
- **Staff:** central-approved application, fixed GPS-derived PIN, manual mapping fallback, many staff per PIN, independent coordination coverage flag, one responsible staff per managed property
- **Billing:** listing subscriptions separate from fixed quoted monthly coordination. Verified provider events and immutable price/cycle/consent snapshots, no client-confirmed payment. Activation requires confirmed advance payment plus staff; cycle starts activation; consented renewal and paid-end cessation. Pro/Max cancellation has no automatic proration with access to paid end; honor required legal/provider/store refunds. No tenant rent/deposit ledger/custody/payout

## Privacy and operational safety

Explicit database grants plus RLS, protected columns and service-only function grants. Private typed document associations enforce purpose, not object paths. Quarantine/validate uploads, sanitize public derivatives, and use live-authorized serving for revocation-sensitive evidence. Signed bearer link expiry alone does not purge CDN caches; downloaded copies cannot be recalled. Evidence retention/legal basis must be settled before real uploads.

Native secure storage protects sessions. Both apps need coherent loading/empty/offline/pending/error/permission-lost states, accessible controls and safe cancellation/account switching. In-app operational inbox is durable; push is best-effort; platform WhatsApp is OTP only. No secrets, OTPs, full phones, sensitive evidence contents or signed URLs in logs.

Implement local synthetic fixtures first; dedicated approved EML targets only. MFC is excluded. Backups/restores must cover database and Storage bytes, with approved performance/support/incident targets. See [current technical references](../openspec/changes/establish-easemylease-foundation/technical-references.md) and [remaining inputs](../openspec/changes/establish-easemylease-foundation/remaining-points.md). Retired full-tenancy/repair models must not reappear through old architecture assumptions.
