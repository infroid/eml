# EaseMyLease OpenSpec workspace

This is a proposed behavioral contract for a product that has not been implemented. The active foundation change captures the intended scope, implementation approach, acceptance scenarios, and remaining decisions. It does not authorize implementation, provisioning, subscriptions, credentials, or publication.

## Start here

- [Foundation proposal](changes/establish-easemylease-foundation/proposal.md)
- [Technical design](changes/establish-easemylease-foundation/design.md)
- [Task and decision gates](changes/establish-easemylease-foundation/tasks.md)
- [Validation evidence and limits](../docs/openspec-validation.md)

The `specs/` baseline is deliberately empty. All new behavioral requirements live in `changes/establish-easemylease-foundation/specs/<capability>/spec.md` as `ADDED Requirements`. This avoids representing unimplemented proposals as existing system behavior. Keep the change active until the relevant work is approved, implemented, and verified; only then sync/archive according to the reviewed scope.

## Workflow and tool version

This workspace uses the official **OpenSpec CLI 1.14.0** and its built-in **spec-driven schema version 1**, verified on 1 October 2026. These are separate versions. Node.js 20.19.0 or newer is required by that CLI release. OpenSpec is a planning tool; it does not add Node.js to the mobile runtime or introduce another application backend.

The current structure is `config.yaml`, change metadata in `.openspec.yaml`, and the four artifacts `proposal.md`, `specs/`, `design.md`, and `tasks.md`. It does not require the legacy `project.md` or copied legacy agent instructions. Tool-specific integrations can be selected later; none is generated as part of this planning-only addition.

Use the pinned official npm package from the repository root, for example:

```sh
npx --yes --package @fission-ai/openspec@1.14.0 openspec --version
npx --yes --package @fission-ai/openspec@1.14.0 openspec list --specs
npx --yes --package @fission-ai/openspec@1.14.0 openspec status --change establish-easemylease-foundation --json
npx --yes --package @fission-ai/openspec@1.14.0 openspec validate establish-easemylease-foundation --type change --strict --json --no-interactive
npx --yes --package @fission-ai/openspec@1.14.0 openspec validate --all --strict --json --no-interactive
```

For direct CLI use after a separately chosen installation, the equivalent commands start with `openspec`. `OPENSPEC_TELEMETRY=0` can be set for telemetry-free local checks. The exact executed validation commands and results are recorded in the validation report.

`status` reports whether artifact files exist. A complete artifact graph or successful syntax validation does **not** mean the business decisions are approved, the requirements are implemented, or the application is secure. Review the decision gates and scenario-to-test coverage before executing tasks.

## Editing requirements

- Use the capability paths declared in the proposal and a `spec.md` filename inside each capability folder
- Start a new capability delta with a meaningful `## Purpose`, followed by `## ADDED Requirements`
- Use `### Requirement: <stable ID and name>`, normative SHALL/MUST wording, and at least one exactly `#### Scenario:` heading per requirement
- State observable inputs/outcomes in WHEN/THEN scenarios; keep classes, SQL details, and execution steps in design/contracts/tasks
- Preserve requirement IDs in scenario coverage and future implementation tests
- After approval changes a decision, update every affected spec, design section, task, and earlier planning document, then rerun validation
- For a later modification of an existing capability, include its entire affected requirement and scenarios under `MODIFIED Requirements`; do not silently discard earlier cases

## Official references

- [OpenSpec repository](https://github.com/Fission-AI/OpenSpec)
- [Verified v1.14.0 release](https://github.com/Fission-AI/OpenSpec/releases/tag/v1.14.0)
- [Pinned default schema and artifact instructions](https://github.com/Fission-AI/OpenSpec/blob/v1.14.0/schemas/spec-driven/schema.yaml)
- [Pinned CLI reference](https://github.com/Fission-AI/OpenSpec/blob/v1.14.0/docs/cli.md)
- [Pinned workflow guide](https://github.com/Fission-AI/OpenSpec/blob/v1.14.0/docs/workflows.md)
