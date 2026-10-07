# EaseMyLease

Read `README.md`, `docs/phase-one.md` and the relevant requirements in `openspec/changes/establish-easemylease-foundation/` before changing behavior.

## Keep it small

- Two native Flutter apps, one shared `eml_core` package and one Supabase backend
- Add an abstraction only for a present responsibility or actual shared callers
- Prefer explicit typed values and narrow commands over code generation or generic CRUD
- Comments explain a non-obvious reason in one precise line; omit narration
- Preserve unrelated changes and leave MFC untouched
- No web admin, separate API server, payment placeholders or simulated authentication success

## Security boundaries

- Authenticated actor and live permission come from the server, never client metadata
- Every listing submission consumes a verified, fresh, action-bound passkey proof
- Every accepted setup send consumes both daily budgets, including failure or unknown delivery
- Public data comes only from approved projections; private originals, phones and unit numbers stay private
- Unknown outcomes retry the original immutable command key without repeating provider effects
- Never add secrets to app config, logs, test fixtures or commits

## Verification

- Run `make check`; missing tools are failures, never skipped successes
- Run the shared package tests separately from both apps
- Test database behavior under real roles, including denied calls and revoked access
- Review grants, RLS and privileged functions independently before merging
- Report native/device/provider checks separately from offline unit and database tests
- Keep unfinished OpenSpec tasks unchecked; record partial evidence in `docs/phase-one.md`

Deployment, production provisioning, provider credentials and store release require separate authorization.
