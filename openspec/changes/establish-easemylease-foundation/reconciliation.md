# Reconciliation and scope history through October 7

## Source and status

Reconciles owner decisions of 1–7 October 2026 into the previously published unimplemented planning change at [4b599807](https://github.com/infroid/eml/commit/4b59980783eb9a60c3708fab15a0950f63ea71bc). There was no application behavior or main spec baseline to migrate. Existing change metadata retains its October 1 creation date; content is updated in place and remains unimplemented.

The D01–D24 contract and Q01–Q26 dispositions in [business-questions.md](business-questions.md) are the current business source. [remaining-points.md](remaining-points.md) consolidates the remaining choices/configuration/verification without reopening settled decisions.

## Material replacements

| Earlier planning content | Current disposition |
| --- | --- |
| One customer/staff app | Two Flutter apps sharing reusable code and Supabase, confirmed Oct 6 |
| OTP for routine login/listing and phone-only setup budget | Passkey action proof retained; Google/Apple before phone/setup OTP; all-inclusive max3 per account AND phone/day at midnight Asia/Kolkata |
| Generic invitation-only staff idea | Self-application, GPS-derived PIN, central approval, fixed one-PIN scope, manual mapping fallback |
| Approximate locality only | Public society/building/floor and approved location fields; specific unit number stays private |
| Unresolved listing count/downgrade | All non-archived count; paid-end downgrade; always newest-created N, superseding the earlier owner-selection option; failed renewal → Free1 |
| In-app viewing confirmation lifecycle | Shared availability and direct WhatsApp handoff only; no final booking state |
| Optional favourites/push language choices | Favourites and operational push/in-app approved; saved-search alerts rejected; English UI |
| Mandatory floor plan suggestion | Explicitly corrected to optional; any drawing type accepted |
| Managed fee-change workflow | Explicitly overridden: agreed fee fixed, no change workflow |
| Undifferentiated financial scope | EML listing/service fees permitted as products; tenant rent/deposit custody/payout still excluded |
| Blanket FIR legal claim | EML incident-specific recovery policy, with non-theft number-loss alternative evidence |

## Requirement/capability history

Because all earlier deltas were unimplemented proposals, editing this change uses ADDED requirements for the current proposed capabilities. It does not manufacture REMOVED changes against an empty implemented baseline.

- AUTH-01–08 now specify the reconciled passkey/setup/recovery/access contract. Earlier invitation/security concepts survive as appropriate in STAFF and MOB; definitions and tests are versioned by this commit
- LIST-01–11 and PLAN-01–07 replace the earlier shorter listing/entitlement proposals with answered policies and narrow gates
- Earlier LIFE-01 viewing behavior is replaced by VIEW-01–04. Earlier LIFE-06 coordination and applicable handover concepts are replaced by COORD-01–07 and STAFF-01–06
- Earlier LIFE-02–05/LIFE-07–09 applications, offers, lease parties, activation, tenancy renewal and move-out are retired from the active build, not declared implemented or permanently rejected
- Earlier FIN-01–07 tenant rent/deposit ledger proposals are retired. They are not reused as labels for EML subscription billing; current billing lives under PLAN/COORD and shared contracts
- Earlier OPS-01–04 repair/inspection/tenancy handover expansion is retired. Applicable private-document/privacy safeguards are preserved in MOB-05/06 and recovery contracts
- MOB-01–09 are reconciled with two apps, approved notifications and the narrowed build

The old proposal remains available in Git history. Do not copy its retired tasks back into the active scope just because their questions were never answered.

## Deferred does not mean rejected

The owner explicitly rejected particular features listed above. By contrast, broader in-app leases, tenant ledgers, repairs and inspections were original suggestions that were not established as approved launch scope. They require a separate deliberate scope decision before any future implementation; no follow-up questionnaire or added architecture is implied now.

## Validation boundary

The [validation report](../../../docs/openspec-validation.md) records strict OpenSpec and independent documentation checks. All code/DB/mobile/provider tests are future tasks. No Supabase resource, MFC project, credential, account permission or payment was changed by reconciliation.

## October 7 authentication refinement

The owner explicitly made the daily three all-inclusive and placed phone entry/OTP after Google or Apple sign-in, so account-level limiting is possible. This supersedes the failed-send exemption recommendation and extends the retained per-phone cap with an independent account cap. Failed/unknown admitted sends consume both; no failure refunds/free resends. Stable identity, same-account phone verification and signed server intents prevent provider/phone switching or direct Auth routes bypassing enforcement. Immutable retries reconcile the original result without another count/send.

G06 is answered. G09 initially recorded the ordinary returning-login ambiguity, then was answered: Google/Apple or passkey sign-in are allowed while sensitive actions retain fresh passkey proof and social-first setup order remains. AUTH-09 adds explicit identity-binding/linking protections and test scenarios. This update changes documentation only and enables no OAuth provider, credential, permission or backend setting.

## Later October 7 policy answers

The owner approved one–two photographs per applicable room/area, with relevant area-based sections for non-room properties; floor plan optional is unchanged. The owner also accepted Google/Apple or passkey returning sign-in, with passkey verification for listing/specified sensitive actions and OTP only for new setup. The phrase “industry standard” accepts that proposed product choice; it is not a claim of universal standards compliance or authorization to weaken action verification. The payment-policy answers below are also included in this batch.

The latest October 7 rule extends deterministic newest-created retention to all downgrades. The earlier owner-selection/default distinction is superseded; failed renewal falls to Free at paid end, and Max→Pro retains five. Excess deactivate with history; retained drafts are not published automatically.

The owner approved no automatic prorated refund for voluntary mid-cycle Pro/Max cancellation, retaining access through the paid month/year end and honoring refunds required by law or the payment provider/app store. All current product-policy questions in remaining-points.md are closed; real launch configuration and technical verification remain explicit.
