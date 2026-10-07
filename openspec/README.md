# EaseMyLease OpenSpec

**Reconciled 7 October 2026. Documentation only; no app/backend implementation.**

The active change is [establish-easemylease-foundation](changes/establish-easemylease-foundation/proposal.md). It records the approved product decisions and proposed technical design for two Flutter iOS/Android apps sharing Supabase. Main `specs/` remains empty until verified implementation is archived.

## Reading order

1. [Confirmed decisions and original question dispositions](changes/establish-easemylease-foundation/business-questions.md)
2. [Consolidated remaining points](changes/establish-easemylease-foundation/remaining-points.md)
3. [Proposal](changes/establish-easemylease-foundation/proposal.md), [design](changes/establish-easemylease-foundation/design.md), [data/command contracts](changes/establish-easemylease-foundation/data-and-command-contracts.md)
4. [Access and test matrix](changes/establish-easemylease-foundation/access-and-test-matrix.md) and [unchecked implementation tasks](changes/establish-easemylease-foundation/tasks.md)
5. [Reconciliation/scope history](changes/establish-easemylease-foundation/reconciliation.md) and [technical references](changes/establish-easemylease-foundation/technical-references.md)

## Capability map

- [identity-access](changes/establish-easemylease-foundation/specs/identity-access/spec.md): social-first setup, passkeys, dual-budget inclusive OTP, recovery and access
- [listings-discovery](changes/establish-easemylease-foundation/specs/listings-discovery/spec.md): categories/content/moderation/freshness/search/favourites
- [plan-entitlements](changes/establish-easemylease-foundation/specs/plan-entitlements/spec.md): quotas, configurable plans, renewals and downgrades
- [viewing-handoff](changes/establish-easemylease-foundation/specs/viewing-handoff/spec.md): shared availability and user-sent WhatsApp
- [managed-coordination](changes/establish-easemylease-foundation/specs/managed-coordination/spec.md): fixed quotes, prepaid service cycles and handover
- [staff-operations](changes/establish-easemylease-foundation/specs/staff-operations/spec.md): self-application, GPS/PIN assignment and central control
- [mobile-platform](changes/establish-easemylease-foundation/specs/mobile-platform/spec.md): two apps, security/privacy, notifications, reliability and release

This revision has 54 requirements and 117 scenarios. G01–G09 distinguish remaining inputs, with G06 and G09 resolved; these are separate from settled D01–D24; T01–T04 are implementer-owned verification. Old broad tenancy/ledger/repair proposals are not active launch requirements.

## Reproduce structural validation

Use the official pinned `@fission-ai/openspec@1.14.1` CLI with a supported Node version. From repository root:

```sh
OPENSPEC_TELEMETRY=0 npx --yes @fission-ai/openspec@1.14.1 validate establish-easemylease-foundation --type change --strict --json --no-interactive
OPENSPEC_TELEMETRY=0 npx --yes @fission-ai/openspec@1.14.1 validate --all --strict --json --no-interactive
OPENSPEC_TELEMETRY=0 npx --yes @fission-ai/openspec@1.14.1 status --change establish-easemylease-foundation --json
```

See [validation evidence](../docs/openspec-validation.md). CLI planning-complete status means artifact completeness, not implementation, business approval of an unresolved gate, passing mobile tests, or deployment permission. Requirement prose stays below the v1.14.1 strict 500-character limit.

The change's `.openspec.yaml` retains its original creation date and built-in `spec-driven` schema. No custom schema, legacy generated agent instructions, or speculative runtime scaffolding is needed. Only archive after actual implementation and verification; do not copy proposed deltas into main specs merely because these documents validate.
