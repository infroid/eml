# Technical references and verification limits

Authentication/identity and changelog references checked **7 October 2026**; other references retained from the **6 October** review. Sources establish technical capabilities/caveats, not product approval, legal guarantees or successful integration in an undeployed app.

## OpenSpec

- [Official v1.14.1 release](https://github.com/Fission-AI/OpenSpec/releases/tag/v1.14.1): pinned for fresh strict validation; requirements over 500 characters fail strict validation
- [Official repository](https://github.com/Fission-AI/OpenSpec): spec-driven proposal/specs/design/tasks workflow
- [Validation evidence](../../../docs/openspec-validation.md): actual commands/results, planning-only boundary

## Passkeys, social sign-in and setup OTP

- [Supabase Google sign-in](https://supabase.com/docs/guides/auth/social-login/auth-google), [Apple sign-in](https://supabase.com/docs/guides/auth/social-login/auth-apple), and the passkey guide below document supported authentication methods. Offering these alternatives is the owner-approved UX, not a claim that a universal industry standard mandates it; provider authentication does not replace action-bound passkey verification
- [Supabase Flutter updateUser](https://supabase.com/docs/reference/dart/auth-updateuser) and [verifyOtp](https://supabase.com/docs/reference/dart/auth-verifyotp): use the authenticated user-update/phone-change verification family and test that the existing social Auth UID is preserved. Do not substitute an unauthenticated phone-sign-in flow
- [Supabase identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking): provider identities can link to an existing user through supported verified flows; this does not authorize merging arbitrary accounts using typed phone/email. Google/Apple subjects, verified-email behavior and Apple relay differences need integration tests

- [Supabase passkeys](https://supabase.com/docs/guides/auth/passkeys) and [Flutter sign-in API](https://supabase.com/docs/reference/dart/auth-signinwithpasskey): native support with supplied authenticator from supabase_flutter 2.15.0+, currently experimental/beta; confirmed nonanonymous account required for enrollment
- [Supabase Auth passkey configuration source](https://github.com/supabase/auth/blob/ce9a8eee0cc042be8c7a42981a7ddae631e41d91/internal/api/passkey_webauthn.go): reviewed source still uses preferred UV; T01 must prove required server-side verification rather than trust a local prompt
- [Start authentication](https://supabase.com/docs/reference/dart/auth-passkey-startauthentication) and [verify authentication](https://supabase.com/docs/reference/dart/auth-passkey-verifyauthentication): sign-in ceremonies issue sessions, not listing-specific authorization. Binding a challenge to a listing action is proposed application work
- [Flutter local_auth](https://pub.dev/packages/local_auth), [Android passkeys](https://developer.android.com/identity/passkeys), [Apple passkeys](https://developer.apple.com/passkeys/): OS biometrics/PIN/passcode and native platform setup; local authentication alone is not backend proof
- [Send SMS Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook): custom WhatsApp delivery with authenticated hook, not a client-only quota
- [Twilio Verify templates](https://www.twilio.com/docs/verify/verification-templates#whatsapp-authentication-templates): India fallback behavior must be checked before selecting a WhatsApp-only provider
- [MFA recovery codes](https://supabase.com/docs/reference/javascript/auth-mfa-recovery-codes-verify): upgrades an existing session; not a promised signed-out passkey recovery mechanism. Recovery codes are outside approved scope

## Data, files and operations

- [Supabase changelog](https://supabase.com/changelog): the October 5 server framework-adapter deprecation does not require adding an adapter/backend here. Check actual selected project/client versions at implementation; no OrioleDB beta requirement is introduced
- [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [API security](https://supabase.com/docs/guides/api/securing-your-api), [Edge authentication](https://supabase.com/docs/guides/functions/auth): grants, row scope, token validation and privileged execution boundaries
- [Smart CDN](https://supabase.com/docs/guides/storage/cdn/smart-cdn): signed-link expiry/revocation does not purge cached content; sensitive evidence requires tested live-authorized serving. Already downloaded copies cannot be recalled
- [Supabase backups](https://supabase.com/docs/guides/platform/backups): database backup does not replace Storage-object recovery
- [Flutter architecture](https://docs.flutter.dev/app-architecture/recommendations) and [Flutter accessibility](https://docs.flutter.dev/ui/accessibility-and-internationalization/accessibility): reusable app/data responsibilities and mobile accessibility validation

## Police documentation: limited legal claim

- [DoT CEIR](https://ceir.sancharsaathi.gov.in/) describes police-report requirements for its lost/stolen-handset blocking service; that purpose is not a universal private-app recovery law
- [CEIR accepted complaint identifiers](https://ceir.sancharsaathi.gov.in/Request/CeirRequestStatus.jsp) and [Delhi Police theft/lost-property routing](https://propertytheft.delhipolice.gov.in/) illustrate that loss reports and theft/FIR procedures differ

The owner approved appropriate police documentation for actual phone/SIM loss or theft, alternative central review for deactivated/reassigned numbers, and tenant/lister identity evidence. State this as **EML policy** and obtain appropriate privacy/legal review before collection. No blanket FIR mandate, commercial lease standard, tax/registration exemption, fee refund rule or app-store payment route is certified by this document.
