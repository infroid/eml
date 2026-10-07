# Implementation checkpoint: 7 October 2026

This is unfinished work preserved for continuation in a dedicated EML coding environment. Do not deploy it, merge it as a working application or interpret declared API contracts as implemented endpoints. The approved foundation specification is unchanged.

## Source preserved

- Root `AGENTS.md`, `.gitignore`, `.editorconfig`, pinned Node/Deno/OpenSpec tooling, Makefile and draft GitHub checks
- Flutter workspace and shared `eml_core`: secure session/PKCE storage, account-generation guards, Google/Apple and native passkey clients, setup UI, typed listing models, command retry persistence, media client and bootstrap
- Customer entry point, shell and browse screen
- Identity/action-proof migration: private accounts, setup reservations and dual budgets, signed delivery intent handling, passkey records/proofs and service command routing
- Partial listing migration: tables, content/term validation, idempotent create/edit/submit/review/state commands and audit helpers
- Media migration and Edge handler/sanitizer: intended private upload, JPEG/PNG decode/re-encode and authorized derivative delivery
- Auth Edge handlers, webhook signature/ticket checks, WhatsApp adapter, required-UV WebAuthn verifier, fail-closed environment example and local Supabase config
- API contract and implementation guide

## Explicitly unfinished

1. Customer shell imports `my_listings_page.dart`, which does not exist yet; the listing editor/submission flow is absent
2. Staff has only a pubspec; staff entry point, review UI and navigation are absent
3. Native Android/iOS projects, Flutter lockfile and Flutter test files are absent
4. Listing migration ends after reconfirmation; finish public wrappers/grants, browse/private reads, contact resolution, staff membership, media registration and any contract endpoints not yet defined
5. Media handler has no `listing-media/index.ts`; confirm all referenced database helpers/types match the completed listing migration
6. `supabase/tests/database.test.mjs` is absent; no SQL behavioral, concurrent, RLS or rollback test result exists
7. Auth/Edge integration tests are absent; the media image test file is present but has not passed
8. Edge dependencies/lock are unfinished: Deno imports need resolution; jpeg-js/pngjs are not yet in the functions package manifest
9. CI references unfinished paths and will fail until the above implementation and tests exist

## Verified at checkpoint

- `make spec-test`: PASS, strict OpenSpec validation, one change
- `git diff --check`: PASS for current tracked changes
- `npm --prefix supabase/tests test`: FAIL, missing `database.test.mjs`
- `deno fmt --check supabase/functions`: FAIL, 9 unformatted files
- Flutter analyzer/unit/widget/native builds: NOT RUN to completion
- Edge type-check/crypto/media tests: NOT RUN to completion
- Local full Supabase reset and real concurrent PostgreSQL tests: NOT RUN
- Hosted Google/Apple, WhatsApp, passkeys and physical-device tests: NOT RUN; require separate environment/provider authorization

Node 24.19.0 and Deno 2.9.6 executed locally. Flutter 3.47.3 was selected from the official repository; its SDK setup was incomplete. The Flutter tool tried an unnecessary cloud-metadata bot-detection probe, which was blocked. Use its documented CI environment setting to suppress that probe; do not request metadata access. Deno direct dependency fetches timed out while npm registry downloads worked; use supported npm/Deno resolution and commit the resulting lockfiles.

## Security review still open

- A preliminary review found `setup_begin` can classify a failed/unknown Auth request as `failed`; verify that an already-claimed unknown provider send can never be downgraded or blindly resent
- Verify OAuth AMR plus linked identity checks really enforce Google/Apple setup sessions, rather than accepting another enabled OAuth provider
- Command single-flight protection was added after a concurrent pending-key race was found; it has not yet been tested
- Verify live session/account/PIN authorization, replay before version checks, atomic audit/outbox, proof single-use, shared phone/account limits, media privacy and stale account cancellation end to end
- Default PostgreSQL EXECUTE privileges and exposed RPC grants must be audited after the partial listing migration is completed

MFC was inspected read-only. No MFC data, credentials, schema or source changed. No live Supabase, provider account, payment or deployment was mutated. Continue from this branch, preserve the OpenSpec requirements and keep production gates closed.
