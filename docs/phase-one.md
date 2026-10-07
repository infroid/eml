# First implementation slice

This branch starts from the approved OpenSpec at `8b66d9165f0e42653d6b0dcac5063b992c81c51b`. It contains incomplete source for the first implementation slice. Work paused for transfer to the user's requested dedicated coding environment; read the [exact checkpoint and missing pieces](implementation-checkpoint.md) first. This guide describes the intended implementation and commands, not a claim that the flow runs. Live provider and physical-device verification remain release gates. Payments, recovery-document intake and managed coordination remain unavailable.

## Shape

- `flutter/apps/customer`: listing and discovery app
- `flutter/apps/staff`: separate moderation app
- `flutter/packages/eml_core`: shared API, session, domain and reusable UI code
- `supabase/migrations`: the only schema history
- `supabase/functions`: auth boundary, WhatsApp hook and media processing
- `supabase/tests`: synthetic database behavior tests

There is no web admin, custom backend server, pipeline framework or code generator. Supabase remains the application backend. Protected writes use named transactional commands; installing the staff app never grants permission.

## Development

Toolchains are pinned in `.node-version`, `package-lock.json` and `flutter/.fvmrc`. Use Node 24.19.0 and Flutter 3.47.3. Deno 2.9.6 is installed as a development dependency. No secret is needed for offline tests.

```sh
make setup
make check
make android-build
make ios-build
```

`ios-build` requires macOS/Xcode. `android-build` requires Android SDK/JDK. Missing tools fail the command rather than turning an unrun check green. The shared package and both apps are tested separately. GitHub Actions runs backend checks, Android tests/builds and an unsigned iOS build; it never deploys.

Only dedicated local synthetic Supabase instances are authorized by this implementation. Read `supabase/config.toml`, the function setup instructions and [API contract](phase-one-api.md) before connecting an app. Supply public app configuration through Dart defines; service keys stay in the Edge environment. Do not use MFC projects, domains, credentials or data.

## Intended behavior to finish and verify

- Phone setup stays on the current verified provider account, with three admitted attempts per account and phone per Kolkata day
- Failed or unknown delivery spends both slots; replay uses the original intent without sending again
- Supabase authenticates passkeys; listing submission additionally requires backend-verified signed user verification and a fresh single-use listing/revision proof
- Every non-archived listing counts against the account capacity, including drafts and rejected content
- Proposed content stays private; approval publishes that exact revision without overwriting immediate price/availability changes
- Photos are decoded and re-encoded before review; staff still checks visible private identifiers before publication
- Browsing never includes private unit numbers or contact; verified contact resolution rechecks current visibility
- Opening WhatsApp is a handoff, never evidence that a message was sent or a viewing confirmed
- Suspended accounts, removed staff and stale PIN assignments are checked live

## Borrowed from MFC

Reviewed `infroid/mfc` read-only: [repository guide](https://github.com/infroid/mfc/blob/master/README.md), [engineering rules](https://github.com/infroid/mfc/blob/master/AGENTS.md), [architecture decisions](https://github.com/infroid/mfc/blob/master/.claude/skills/mfc-architecture-decisions/SKILL.md), [shared package](https://github.com/infroid/mfc/blob/master/flutter/packages/mfc_core/pubspec.yaml), [chef routing](https://github.com/infroid/mfc/blob/master/flutter/apps/chef/lib/core/router/chef_router.dart) and [test hook](https://github.com/infroid/mfc/blob/master/.githooks/pre-push).

Retained its shared-core boundary, testable state decisions, database-owned roles and behavioral SQL checks. Avoided its custom feeder/schema migration ledger, duplicated web/native assets, dormant admin screens, broad pipeline surface and codegen dependency overrides. Tests here fail if required tooling is absent and run in CI, rather than relying only on local hooks. EML checks current database scope rather than trusting stale JWT role claims.

## Remaining release gates

1. Approve a dedicated EML environment and configure Google/Apple, WhatsApp sender/template and authenticated delivery hook
2. Configure passkey RP/origins, Android/iOS associations and signing identities for both apps; verify required-UV enrollment/login/action flows on physical devices
3. Verify direct hosted Auth routes cannot bypass same-account setup, dual budgets or hook policy; test rollback and real provider uncertainty without free resend
4. Exercise secure storage lock/restart, account switching, passkey cancellation, photo interruption, accessibility and WhatsApp availability on both platforms
5. Complete approved legal/privacy/support inputs and deployment/restore rehearsal before real users; document intake, paid products, ranking configuration and staff-location onboarding remain separate scope

No OpenSpec task is marked complete merely because a portion was coded. The approved design and full acceptance matrix remain the product contract; this first slice does not archive that change.

## Verification evidence

Verification paused at the [checkpoint](implementation-checkpoint.md). Strict OpenSpec validation passes; database tests and Edge formatting currently fail, while app and provider checks have not passed. Source-level and synthetic tests do not prove hosted Auth, delivery-provider or physical-device behavior.

`npm audit` identifies the unpatched [braces nested-pattern denial of service](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) transitively in OpenSpec 1.14.1, a development-only validator. It is not shipped in either app or Edge function. Keep validation inputs trusted and do not run OpenSpec as a public service. No known patched release exists as of 7 October 2026; downgrading OpenSpec to an incompatible legacy release is not used as a cosmetic audit fix.
