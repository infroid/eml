# OpenSpec validation report

**Reviewed: 7 October 2026. Result: PASS for document structure, requirement/scenario traceability and independent reconciliation review.** This is documentation-only approval. The applications, backend and provider integrations are unimplemented; remaining policy, configuration and verification gates still apply.

## Scope and tool provenance

- Active change: `establish-easemylease-foundation`
- Reviewed baseline: [cc0aded3a8105eaac4308a1a9f8923ff9a46c6b8](https://github.com/infroid/eml/commit/cc0aded3a8105eaac4308a1a9f8923ff9a46c6b8), the published October 6 reconciliation; the input snapshot was verified against all 26 remote Git blob hashes before editing
- Reviewed product decisions: 1–7 October 2026, with the October 7 inclusive OTP and social-first setup clarification taking precedence
- Official package pinned and executed: `@fission-ai/openspec@1.14.1`, installed outside the product directory
- Executed CLI version: **1.14.1**; built-in workflow: **spec-driven**, schema version **1**
- Validation host: Node.js **24.19.0**, npm **11.9.0**, Linux; the package requires Node.js **20.19.0 or newer**

The official latest-release page identified 1.14.1 during this review. Fresh checks used its strict requirement-length validation; the October 6 result was not reused for the changed documents. CLI help and the installed schema instructions were inspected. No CLI dependency tree, cache or validation tooling was added to the product repository.

Sources: [official 1.14.1 release](https://github.com/Fission-AI/OpenSpec/releases/tag/v1.14.1), [pinned package metadata](https://github.com/Fission-AI/OpenSpec/blob/v1.14.1/package.json), [pinned schema](https://github.com/Fission-AI/OpenSpec/blob/v1.14.1/schemas/spec-driven/schema.yaml), [pinned CLI reference](https://github.com/Fission-AI/OpenSpec/blob/v1.14.1/docs/cli.md).

## Executed checks

The pinned binary was run from the repository root with telemetry disabled. The equivalent commands, with that binary on `PATH`, are:

```sh
export OPENSPEC_TELEMETRY=0
export DO_NOT_TRACK=1
export CI=1
openspec --version
openspec validate establish-easemylease-foundation --type change --strict --json --no-interactive
openspec validate --all --strict --json --no-interactive
openspec status --change establish-easemylease-foundation --json
openspec show establish-easemylease-foundation --type change --json --deltas-only
openspec list --specs --json
openspec doctor --json
openspec instructions apply --change establish-easemylease-foundation --json
```

All commands exited **0**. The last command only reads implementation instructions and progress; it does not execute implementation tasks.

| Check | Observed result |
| --- | --- |
| Exact change, strict | 1 passed, 0 failed; empty issue list |
| All changes/specs, strict | 1 change passed, 0 failed; 0 main specs; empty issue list |
| Artifact graph | Proposal, specs, design and tasks present; planning complete |
| Parsed deltas | 53 ADDED requirements across 7 capabilities |
| Scenario inventory | 112 correctly headed WHEN/THEN scenarios |
| Implementation progress | 36 tasks, 0 complete, 36 remaining |
| Main specification inventory | Empty, intentionally |
| Root health | Healthy; no relationship findings |

The validation JSON's `version: "1.0"` is a report-format version, not the CLI release. `isPlanningComplete: true`, the compatibility field `isComplete: true`, and artifact status `done` mean the planning files exist. They do not mean the product is implemented, tested, legally reviewed or ready for release.

## Independent structural and traceability review

| Capability | Requirements | Scenarios |
| --- | ---: | ---: |
| identity-access | 9 | 24 |
| listings-discovery | 11 | 22 |
| plan-entitlements | 7 | 14 |
| viewing-handoff | 4 | 8 |
| managed-coordination | 7 | 14 |
| staff-operations | 6 | 12 |
| mobile-platform | 9 | 18 |
| **Total** | **53** | **112** |

Independent parsing and inspection verified:

- All seven capability paths match the proposal; each has a meaningful Purpose of at least 50 characters
- All 53 requirement IDs are unique, contain SHALL/MUST and have at least one exactly four-hash Scenario with WHEN/THEN
- Requirement descriptions are at most **431 characters**, below the strict 500-character limit
- All 53 requirements map to 53 distinct test-group IDs; all 112 scenario names match the matrix exactly, with no missing, extra or mismatched cases
- All 36 implementation tasks remain unchecked and state a verification action or outcome; archive is an untracked workflow follow-up rather than a prerequisite to completing implementation progress
- D01–D24 decisions, Q01–Q26 historical dispositions, the G01–G09 register and T01–T04 technical gates are present; G06 is resolved, while G09 records the separate ordinary returning-login question
- Relative document links and Markdown heading targets resolve; no broken local references were found
- Pattern checks found no embedded credential tokens/private keys or nonportable private/local links; this is a bounded document scan, not a security certification
- The 26-file delivery contains Markdown, YAML metadata/configuration and empty directory markers only; no application code, migrations, generated build or provider configuration is included

The [access and test matrix](../openspec/changes/establish-easemylease-foundation/access-and-test-matrix.md) is a planned acceptance suite. Matching scenario names does not mean those application tests have run.

## Business reconciliation review

The October 7 changes to the specification, decision register, design, data/command contracts, test matrix, tasks, OpenSpec context/README and narrative documents were reviewed together. The six non-identity capability specifications remain byte-for-byte unchanged from the reviewed baseline. The reconciled documents preserve:

1. **Two apps and bounded identity:** customer and EML staff/admin Flutter apps share Supabase. Google/Apple authentication precedes phone entry and WhatsApp setup OTP; phone verification stays on the same Auth user. Passkey enrollment and listing/sensitive-action proof remain, with OS PIN/passcode fallback. Signup/new-device setup share all-inclusive limits of three attempts per account AND per phone/day, reset at midnight Asia/Kolkata; the future ordinary social-versus-passkey login role remains G09
2. **Exceptional recovery distinctions:** central-admin review, tenant government ID, additional lister property registration documents, appropriate police documentation for actual loss/theft, and alternative evidence for deactivated/reassigned numbers. This is EML policy, not a blanket Indian-law FIR claim; routine listing proof remains concern-triggered
3. **Marketplace and moderation:** nationwide listings, residential/commercial separation, manual review, private proposed edits with the approved version still public, immediate price/availability fields, team-first report handling and 30-day freshness
4. **Capacity and subscriptions:** all non-archived listings count under 1/5/25; requested downgrades occur at paid-period end with selected retention or newest-created fallback. Pro/Max monthly/annual offers use configurable prelaunch prices and consented renewal
5. **External viewing handoff:** recurring availability and shared slots lead to a user-sent WhatsApp message. EML does not infer sending, exclusive reservation or final booking confirmation
6. **Staff and coordination:** fixed GPS-derived staff PIN after central approval, central fallback, separate coverage switch, one responsible staff member per property and reassignment/handover checks. The manually accepted coordination fee stays fixed, with advance payment, payment-plus-staff activation, activation-based cycles and paid-end cessation on cancellation/nonpayment
7. **Corrections and scope exclusions:** optional floor plans, English UI, favourites without saved-search alerts, no broker-team workspace, no fee-change workflow, and no tenant-money custody. Earlier leases, tenant ledgers and repair/inspection proposals are retired from the active build without being misrepresented as implemented or permanently rejected

The historical capability/requirement transitions are documented in [reconciliation history](../openspec/changes/establish-easemylease-foundation/reconciliation.md). Removed unimplemented proposal paths are not fabricated as removals from a nonexistent implemented baseline.

## October 7 authentication acceptance review

The identity spec, design, data contracts, access matrix and planned tests consistently require:

- A server-verified Google/Apple-backed account before setup phone entry/send; the session alone does not grant completed phone/passkey setup, contact access, staff privileges or listing confirmation
- Same-Auth-user phone verification; session changes cannot bind an outstanding OTP or passkey setup to another account. Distinct users are not automatically merged from typed phone/email data; cross-account collisions use controlled ownership resolution and non-enumerating responses
- Atomic account-day AND phone-day admission, with neither partially charged when either is exhausted. All admitted failures, including proven pre-dispatch failures and unknown outcomes, remain counted. Independently committed reservations survive an enclosing Auth rollback
- A canonical account quota across linked providers and phone changes, plus a shared normalized-phone quota across accounts; no claim of perfect human deduplication across wholly unrelated identities
- Immutable intent retries, including across midnight, return or reconcile the original reservation without another debit or send. A genuinely new resend consumes a new attempt; uncertain delivery cannot trigger a blind resend
- Server enforcement on every enabled direct Auth update/send/resend route, trusted hook target/account binding, durable dispatch deduplication and no plaintext OTP storage/logging; these are T02 runtime proof obligations
- Separate setup-OTP access and passkey action-proof access, avoiding an invented social-reauthentication requirement for ordinary passkey actions. G06 is answered; G09 does not weaken existing passkey proof or silently settle future ordinary login UX

The review corrected ambiguous combined OTP/passkey access wording and two summaries that had still described resolved G06 as an open input. The final files were rechecked after those corrections. New planned cases add social-first setup, inclusive failure accounting, independent account/phone limits, Auth rollback durability, provider linking, cross-account collision privacy and account switching during verification.

## Remaining limits and not-run checks

The [remaining-points checklist](../openspec/changes/establish-easemylease-foundation/remaining-points.md) still separates narrow policy choices, launch configuration and implementer-owned proof. OTP failure counting is resolved by the October 7 instruction. Exact photo minimum/non-room validation, listing-payment exception handling and G09 ordinary returning-login role remain unresolved. Actual prices, providers, supported PINs, work-contact numbers, legal/privacy terms and operational targets remain inputs.

No Flutter build/analyzer, widget/device test, Supabase migration, SQL/RLS or concurrency test, live authentication ceremony, WhatsApp delivery, recurring payment, file-revocation test, restore drill, security penetration test or app-store review ran. In particular, experimental native passkey support and required signed user verification/action binding remain technical gates, not proven integration.

This review accessed no live Supabase project and changed no MFC resource, OAuth/provider configuration, credential, account permission, payment mandate or production service. The only configuration-file edit is OpenSpec planning context/rules, not application or backend settings. Publication of these documents is separate from implementation and operational approval. Revalidate affected documents after any subsequent edit and record exact-build runtime evidence before release or archive.
