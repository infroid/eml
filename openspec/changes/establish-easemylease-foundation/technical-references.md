# Technical reference checks

Reviewed 1 October 2026. Sources support technical constraints, not business/legal approval or claims about an undeployed system. Recheck exact versions/configuration at implementation. No provider account, credential, project, payment, or live migration was created for this specification.

## OpenSpec

- [Official OpenSpec v1.14.0 release](https://github.com/Fission-AI/OpenSpec/releases/tag/v1.14.0): pinned validation tool version used for this documentation
- [Official repository and current workflow](https://github.com/Fission-AI/OpenSpec): `spec-driven` artifact layout; proposal, capability deltas, design, and unchecked implementation tasks
- Local validation evidence and actual commands are in [the validation report](../../../docs/openspec-validation.md)

## Supabase and WhatsApp

- [Supabase changelog index](https://supabase.com/changelog.md): reviewed for current platform changes; selected project defaults/engine still need verification
- [Phone sign-in](https://supabase.com/docs/guides/auth/phone-login): Auth phone OTP and native WhatsApp provider support; do not infer arbitrary provider/channel compatibility
- [Send SMS Auth Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook) and [Auth Hooks](https://supabase.com/docs/guides/auth/auth-hooks): replace delivery through a trusted hook, validate signatures/payloads, and respect the short execution budget; test target phone and retry identity against the deployed version
- [Twilio Verify authentication templates](https://www.twilio.com/docs/verify/verification-templates#whatsapp-authentication-templates): current documentation states India WhatsApp verification falls back to SMS, so it is not an assumed WhatsApp-only solution
- [Twilio WhatsApp authentication content](https://www.twilio.com/docs/content/whatsappauthentication): candidate template-based transport requiring separate provider/sender/template approval, not the same product as Twilio Verify
- [Dart OTP request](https://supabase.com/docs/reference/dart/auth-signinwithotp) and [Dart OTP verification](https://supabase.com/docs/reference/dart/auth-verifyotp): validate client API/channel semantics against the pinned SDK rather than copying another language's call

## Authorization, files, and data integrity

- [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) and [API security](https://supabase.com/docs/guides/api/securing-your-api): explicit grants and row predicates; metadata/JWT freshness and view/function privileges require deliberate review
- [Edge Function authentication](https://supabase.com/docs/guides/functions/auth) and [Database functions](https://supabase.com/docs/guides/database/functions): separate user-scoped access from privileged server execution; validate the actor and function grants
- [Storage access control](https://supabase.com/docs/guides/storage/security/access-control), [private/public buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals), and [Smart CDN](https://supabase.com/docs/guides/storage/cdn/smart-cdn): private objects need authorization; signed bearer links/cache behavior do not guarantee immediate revocation. Use live-authorized serving and test warm caches for revocation-sensitive evidence; already downloaded copies cannot be recalled
- [PostgreSQL range constraints](https://www.postgresql.org/docs/current/rangetypes.html#RANGETYPES-CONSTRAINT): exclusion constraints support non-overlap of a single shared allocation domain
- [Backups](https://supabase.com/docs/guides/platform/backups): database backup alone is not a backup of Storage object bytes; verify both during recovery

## Flutter

- [Flutter architecture recommendations](https://docs.flutter.dev/app-architecture/recommendations) and [navigation](https://docs.flutter.dev/ui/navigation): separation of UI/data responsibilities and coherent routing
- [Supabase Flutter guide](https://supabase.com/docs/guides/getting-started/quickstarts/flutter) and [supabase_flutter package README](https://github.com/supabase/supabase-flutter/blob/main/packages/supabase_flutter/README.md): integration/session storage must use pinned tested APIs
- [Flutter deep links](https://docs.flutter.dev/ui/navigation/deep-linking): test single link ownership and cold/warm starts
- [Flutter accessibility](https://docs.flutter.dev/ui/accessibility-and-internationalization/accessibility): platform accessibility must be tested on actual target devices

## Explicit limits of this research

No commercial lease duration, registration exemption, tax treatment, tenant-screening legality, financial custody suitability, provider price, or contractual promise is established here. Those depend on owner choices and jurisdiction-specific professional review. The residential eleven-month value is a requested editable product default only.
