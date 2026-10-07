# OpenSpec validation report

**Reviewed: 7 October 2026. Result: PASS for document structure, requirement/scenario traceability and independent policy reconciliation.** This report covers the final photo, returning-login, downgrade and voluntary-cancellation policy batch. It is documentation-only validation. The apps, backend and provider integrations remain unimplemented; launch configuration and runtime verification gates still apply.

## Scope and tool provenance

- Active change: `establish-easemylease-foundation`
- Reviewed baseline: [61a1867bd038c381798e09eb75d181797b0599cd](https://github.com/infroid/eml/commit/61a1867bd038c381798e09eb75d181797b0599cd), the published October 7 social-first/inclusive-OTP reconciliation. Its 26-file input snapshot was verified against the published files; the independent review also matched that snapshot to its recorded SHA-256 manifest
- Reviewed owner decisions: 1–7 October 2026, including the latest photo, returning-login, all-downgrade retention and cancellation/refund answers. Later explicit answers supersede earlier recommendations
- Pinned official package and executed CLI: **`@fission-ai/openspec@1.14.1`**, installed outside the product directory
- Built-in workflow: **spec-driven**, schema version **1**; original change creation date retained as **2026-10-01**
- Validation host: Node.js **24.19.0**, npm **11.9.0**, Linux; the installed package requires Node.js **20.19.0 or newer**

Fresh checks ran against the final frozen documents and again after this report was replaced. No earlier validation result was substituted for the changed files. No CLI dependency tree, cache or validation tooling was added to the product delivery. This review uses the pinned version and does not assert that it will remain the latest release.

References: [official 1.14.1 release](https://github.com/Fission-AI/OpenSpec/releases/tag/v1.14.1), [pinned package metadata](https://github.com/Fission-AI/OpenSpec/blob/v1.14.1/package.json), [pinned schema](https://github.com/Fission-AI/OpenSpec/blob/v1.14.1/schemas/spec-driven/schema.yaml), [pinned CLI reference](https://github.com/Fission-AI/OpenSpec/blob/v1.14.1/docs/cli.md).

## Executed checks

The pinned binary was run from the delivery root with telemetry disabled. Equivalent commands, with that binary on `PATH`, are:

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

All commands exited **0**. Reading apply instructions does not execute implementation tasks.

| Check | Observed result |
| --- | --- |
| Exact change, strict | 1 passed, 0 failed; empty issue list |
| All changes/specs, strict | 1 change passed, 0 failed; 0 main specs; empty issue list |
| Artifact graph | Proposal, specs, design and tasks present; planning complete |
| Parsed deltas | 54 ADDED requirements across 7 capabilities |
| Scenario inventory | 117 correctly headed WHEN/THEN scenarios |
| Implementation progress | 36 tasks, 0 complete, 36 remaining |
| Main specification inventory | Empty, intentionally |
| Root health | Healthy; no relationship findings |

The validation JSON's `version: "1.0"` is its report-format version, not the CLI release. `isPlanningComplete: true`, compatibility field `isComplete: true` and artifact status `done` mean the planning files exist. They do not establish implementation, application test success, legal compliance or release readiness.

## Independent structural and traceability review

| Capability | Requirements | Scenarios |
| --- | ---: | ---: |
| identity-access | 9 | 25 |
| listings-discovery | 11 | 23 |
| plan-entitlements | 8 | 17 |
| viewing-handoff | 4 | 8 |
| managed-coordination | 7 | 14 |
| staff-operations | 6 | 12 |
| mobile-platform | 9 | 18 |
| **Total** | **54** | **117** |

Independent parsing and inspection verified:

- All seven capability paths match the proposal; each has a meaningful Purpose of at least 50 characters
- All 54 requirement IDs are unique, contain SHALL/MUST and have at least one exactly four-hash Scenario with WHEN/THEN
- Requirement descriptions are at most **455 characters**, below the strict 500-character limit
- All 54 requirements map to 54 distinct test-group IDs; all 117 scenario names match the matrix exactly, with no missing, extra or mismatched cases
- All 36 implementation tasks remain unchecked and include a verification action or outcome; archive remains an untracked workflow follow-up after verified implementation
- D01–D24 decisions, Q01–Q26 historical dispositions, G01–G09 and T01–T04 are present, unique and referenced consistently. G06 and G09 are resolved; no photo-minimum or ordinary-login policy question remains open
- Relative document links and Markdown heading targets resolve; no broken local references were found
- Bounded pattern checks found no embedded credential tokens/private keys or nonportable private/local links. This is not a security certification
- The 26-file delivery contains 22 Markdown documents, two YAML metadata/configuration files and two empty directory markers. No application code, migrations, build output or provider configuration is included

The [access and test matrix](../openspec/changes/establish-easemylease-foundation/access-and-test-matrix.md) is a planned acceptance suite. Scenario traceability does not mean those application tests have run.

## Final October 7 policy reconciliation

The capability specifications, decision register, design, data/command contracts, test matrix, unchecked tasks, context/README and narrative documents were reviewed together. Identity, listings and plan capabilities changed from the baseline; the other four capability specifications remain byte-for-byte unchanged.

1. **Photos:** one or two photos are mandatory for each applicable room/area, including relevant bathroom, kitchen, balcony and shared areas. Non-room properties use relevant area-based sections; nonexistent rooms are not invented. A third image is rejected and a missing applicable image blocks submission. Floor plans remain optional. LIST-07 and its added missing-photo scenario express this consistently
2. **Returning sign-in:** Google/Apple or an enrolled passkey are permitted for ordinary returning login without routine OTP. Listing and specified sensitive actions still require fresh server-verified, action-bound passkey proof. A social session is not a substitute. AUTH-01 adds the returning-social scenario; G09 is resolved. The accepted UX is not represented as a universal industry-standard mandate
3. **Every downgrade:** at paid-period end, retain the most recently **created** N currently non-archived listings allowed by the resulting tier, with stable ID tie-breaking and no owner-selection override. Max→Pro retains five; failed Pro/Max renewal falls to Free and retains one. Creation time is immutable, edits do not change priority, and excess deactivate without deleting history. The proposed system-archive representation preserves non-archived quota counting. Existing manual archives are not restored; retained drafts/unapproved content do not become public. PLAN-04 and tasks retain concurrency safeguards
4. **Voluntary cancellation:** mid-cycle Pro/Max cancellation stops future renewal and preserves paid access to the month/year end, without an automatic prorated unused-time refund. Applicable law and verified provider/app-store refund requirements remain honored through auditable payment/entitlement reconciliation. New PLAN-08 and two scenarios cover the default and required exception. This is not an absolute no-refund rule and adds no unapproved coordination-refund promise

No active earlier owner-selected-retention default, unresolved minimum-photo rule, pending returning-login question or pending voluntary-cancellation policy was found. Historical superseded choices are labelled as history. The [remaining-points checklist](../openspec/changes/establish-easemylease-foundation/remaining-points.md) contains actual launch inputs and implementer-owned verification rather than reopening these product choices.

## Preserved safeguards and scope

The review also confirmed preservation of the baseline contracts:

- **Social-first setup:** Google/Apple authentication precedes phone entry and WhatsApp setup OTP. Phone verification/passkey enrollment stays on the same server-owned EML/Auth account; an incomplete setup does not silently become contact-ready or acquire staff permissions
- **Inclusive dual OTP budgets:** maximum three admitted new attempts per account AND per normalized phone/day, including failed/unknown sends, reset at midnight Asia/Kolkata. Both budgets are admitted atomically; durable reservations survive Auth rollback. Same-intent retries, including across midnight, do not debit or send twice. Phone or linked-provider switching creates no extra allowance; every enabled direct route must enforce the same policy
- **Identity and action proof:** no client-selected quota owner, unsafe phone/email account merge, local-biometric authorization or generic recent-session substitute. Passkey proof remains bound to account, purpose, listing and revision with signed user verification, expiry and single use. Native feasibility, required verification and bypass denial remain T01/T02 proof obligations
- **Recovery and privacy:** central exceptional recovery preserves tenant/lister and lost/stolen versus deactivated/reassigned-number evidence distinctions. The police-document rule is EML policy, not a blanket legal claim. Routine listing documents remain concern-triggered; sensitive collection and retention require reviewed setup
- **Marketplace:** two Flutter apps sharing Supabase; nationwide residential/commercial listings; manual review and private proposed revisions; approved content stays public during review; price/availability updates remain immediate; public society/floor but private unit/contact/evidence; 30-day freshness
- **Viewing, staff and coordination:** shared availability and user-sent WhatsApp handoff never imply message delivery or final booking. Fixed approved staff PIN, central fallback, separate coverage control and one responsible staff member per property remain. Fixed manually accepted coordination fee, advance payment, staff-backed activation, activation-based cycle and paid-end cessation are unchanged
- **Scope exclusions:** no tenant-money custody, shared broker workspace, saved-search alerts, mandatory floor plan, in-app chat/final booking confirmation or fee-change workflow. Earlier lease, tenant-ledger and repair proposals remain outside the active build without being misrepresented as implemented or permanently rejected

## Remaining limits and not-run checks

Actual prices/taxes, payment/provider/store routes, operator/legal/privacy terms, private-evidence retention, enabled PINs, work contacts, infrastructure credentials and measurable operational targets still require launch configuration or approval. Applicable legal/provider exceptions require proper implementation; this documentation review is not legal advice, refund execution or store-policy certification.

No Flutter build/analyzer, widget/device test, Supabase migration, SQL/RLS or concurrency test, live authentication ceremony, WhatsApp delivery, recurring payment, refund, file-revocation test, restore drill, penetration test or app-store review ran. Experimental native passkeys and required signed user-verification/action binding remain technical gates, not proven integrations.

This review accessed no live Supabase project and changed no MFC resource, OAuth/provider configuration, credential, permission, payment mandate or production service. OpenSpec context/rules are planning configuration only. Publication of these documents is separate from app implementation and operational approval. Revalidate affected documents after subsequent edits and record exact-build runtime evidence before release or archive.
