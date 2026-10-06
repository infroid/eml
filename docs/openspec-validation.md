# OpenSpec validation report

**Reviewed: 6 October 2026. Result: PASS for document structure, requirement/scenario traceability and independent reconciliation review.** This is documentation-only approval. The applications, backend and provider integrations are unimplemented; remaining policy, configuration and verification gates still apply.

## Scope and tool provenance

- Active change: `establish-easemylease-foundation`
- Prior published planning baseline: [4b59980783eb9a60c3708fab15a0950f63ea71bc](https://github.com/infroid/eml/commit/4b59980783eb9a60c3708fab15a0950f63ea71bc)
- Reviewed product decisions: 1–6 October 2026, with later explicit corrections taking precedence
- Official package pinned and executed: `@fission-ai/openspec@1.14.1`, installed outside the product directory
- Executed CLI version: **1.14.1**; built-in workflow: **spec-driven**, schema version **1**
- Validation host: Node.js **24.19.0**, npm **11.9.0**, Linux; the package requires Node.js **20.19.0 or newer**

The official latest-release page identified 1.14.1 during this review. Its stricter requirement-length check was used, rather than reusing the October 1 validation result from 1.14.0. CLI help and the installed schema instructions were inspected. No CLI dependency tree, cache or validation tooling was added to the product repository.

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
| Parsed deltas | 52 ADDED requirements across 7 capabilities |
| Scenario inventory | 105 correctly headed WHEN/THEN scenarios |
| Implementation progress | 36 tasks, 0 complete, 36 remaining |
| Main specification inventory | Empty, intentionally |
| Root health | Healthy; no relationship findings |

The validation JSON's `version: "1.0"` is a report-format version, not the CLI release. `isPlanningComplete: true`, the compatibility field `isComplete: true`, and artifact status `done` mean the planning files exist. They do not mean the product is implemented, tested, legally reviewed or ready for release.

## Independent structural and traceability review

| Capability | Requirements | Scenarios |
| --- | ---: | ---: |
| identity-access | 8 | 17 |
| listings-discovery | 11 | 22 |
| plan-entitlements | 7 | 14 |
| viewing-handoff | 4 | 8 |
| managed-coordination | 7 | 14 |
| staff-operations | 6 | 12 |
| mobile-platform | 9 | 18 |
| **Total** | **52** | **105** |

Independent parsing and inspection verified:

- All seven capability paths match the proposal; each has a meaningful Purpose of at least 50 characters
- All 52 requirement IDs are unique, contain SHALL/MUST and have at least one exactly four-hash Scenario with WHEN/THEN
- Requirement descriptions are at most **406 characters**, below the strict 500-character limit
- All 52 requirements map to 52 distinct test-group IDs; all 105 scenario names match the matrix exactly, with no missing, extra or mismatched cases
- All 36 implementation tasks remain unchecked and state a verification action or outcome; archive is an untracked workflow follow-up rather than a prerequisite to completing implementation progress
- D01–D24 decisions, Q01–Q26 historical dispositions, G01–G08 remaining inputs and T01–T04 technical gates are present and consistently distinguished
- Relative document links and Markdown heading targets resolve; no broken local references were found
- Pattern checks found no embedded credential tokens/private keys or nonportable private/local links; this is a bounded document scan, not a security certification
- The 26-file delivery contains Markdown, YAML metadata/configuration and empty directory markers only; no application code, migrations, generated build or provider configuration is included

The [access and test matrix](../openspec/changes/establish-easemylease-foundation/access-and-test-matrix.md) is a planned acceptance suite. Matching scenario names does not mean those application tests have run.

## Business reconciliation review

The specification, decision register, design, data/command contracts, test matrix, tasks, OpenSpec context/README and all four prior narrative documents were reviewed together. They consistently preserve:

1. **Two apps and bounded identity:** customer and EML staff/admin Flutter apps share Supabase. Routine authentication/listing confirmation uses passkeys with OS PIN/passcode fallback; signup/new-device setup alone uses the shared three-per-phone daily WhatsApp OTP budget, reset at midnight Asia/Kolkata
2. **Exceptional recovery distinctions:** central-admin review, tenant government ID, additional lister property registration documents, appropriate police documentation for actual loss/theft, and alternative evidence for deactivated/reassigned numbers. This is EML policy, not a blanket Indian-law FIR claim; routine listing proof remains concern-triggered
3. **Marketplace and moderation:** nationwide listings, residential/commercial separation, manual review, private proposed edits with the approved version still public, immediate price/availability fields, team-first report handling and 30-day freshness
4. **Capacity and subscriptions:** all non-archived listings count under 1/5/25; requested downgrades occur at paid-period end with selected retention or newest-created fallback. Pro/Max monthly/annual offers use configurable prelaunch prices and consented renewal
5. **External viewing handoff:** recurring availability and shared slots lead to a user-sent WhatsApp message. EML does not infer sending, exclusive reservation or final booking confirmation
6. **Staff and coordination:** fixed GPS-derived staff PIN after central approval, central fallback, separate coverage switch, one responsible staff member per property and reassignment/handover checks. The manually accepted coordination fee stays fixed, with advance payment, payment-plus-staff activation, activation-based cycles and paid-end cessation on cancellation/nonpayment
7. **Corrections and scope exclusions:** optional floor plans, English UI, favourites without saved-search alerts, no broker-team workspace, no fee-change workflow, and no tenant-money custody. Earlier leases, tenant ledgers and repair/inspection proposals are retired from the active build without being misrepresented as implemented or permanently rejected

The historical capability/requirement transitions are documented in [reconciliation history](../openspec/changes/establish-easemylease-foundation/reconciliation.md). Removed unimplemented proposal paths are not fabricated as removals from a nonexistent implemented baseline.

## Remaining limits and not-run checks

The [remaining-points checklist](../openspec/changes/establish-easemylease-foundation/remaining-points.md) still separates narrow policy choices, launch configuration and implementer-owned proof. OTP failure counting, exact photo minimum/non-room validation, and listing-payment exception handling are not silently settled by this pass. Actual prices, providers, supported PINs, work-contact numbers, legal/privacy terms and operational targets remain inputs.

No Flutter build/analyzer, widget/device test, Supabase migration, SQL/RLS or concurrency test, live authentication ceremony, WhatsApp delivery, recurring payment, file-revocation test, restore drill, security penetration test or app-store review ran. In particular, experimental native passkey support and required signed user verification/action binding remain technical gates, not proven integration.

This review accessed no live Supabase project and changed no MFC resource, credential, account permission, payment mandate or production service. Publication of these documents is separate from implementation and operational approval. Revalidate affected documents after any subsequent edit and record exact-build runtime evidence before release or archive.
