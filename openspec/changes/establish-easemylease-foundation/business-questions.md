# Confirmed decisions and remaining launch inputs

Reconciled through **7 October 2026**. This replaces the obsolete “three answered, 23 pending” summary. The original Q01–Q26 IDs are retained below for history; answered subquestions are not reopened. Latest explicit owner corrections take precedence over earlier recommendations. Technical safeguards are proposed engineering requirements, not invented business approvals.

## Confirmed product contract

| ID | Confirmed decision | Owner decision dates |
| --- | --- | --- |
| D01 | Flutter/Dart, iOS/Android. Separate customer/lister and EML staff/admin apps; shared Supabase backend and reusable code. No web/admin website | Oct 1, Oct 6 |
| D02 | Nationwide listings; coordination eligibility controlled by PIN code, independently enabled by central admin | Oct 3–4 |
| D03 | Separate residential/commercial flows. Residential entire homes and individual rooms. Editable residential default 11 calendar months; lister may specify terms. Commercial offices, shops/showrooms and warehouses plus broad subtype coverage direction; no invented universal legal term | Oct 1, Oct 3 |
| D04 | Owners, authorized brokers and property-management businesses may list; roles and brokerage disclosed. One account can list and enquire. No shared broker/business staff workspace or team billing | Oct 3 |
| D05 | Google/Apple sign-in establishes the account before phone entry and WhatsApp setup OTP. Returning users may sign in with Google/Apple or an enrolled passkey; fresh passkey verification remains for listing/specified sensitive actions. OS PIN/passcode accepted; no routine returning-login OTP | Oct 3, Oct 7 |
| D06 | All-inclusive maximum three new OTP attempts per account AND per phone/day across signup/new-device setup; failed/unknown sends included. Both counters reset 00:00 Asia/Kolkata. One immutable transport retry does not count/send twice. Phone or linked-provider switching creates no extra account allowance | Oct 3, Oct 7 |
| D07 | Central-admin exceptional recovery when all passkeys and old phone are inaccessible: tenants government ID; listers additionally property registration document. Actual lost/stolen phone/SIM requires appropriate police documentation such as loss report/FIR as applicable. Deactivated/reassigned numbers allow central-admin alternative evidence. This is EML policy, not a blanket Indian-law FIR mandate | Oct 6 |
| D08 | Authority-to-list declaration routinely; documentary proof only when a reviewer finds concern. Exceptional recovery evidence is a separate policy | Oct 6 |
| D09 | Every listing needs manual EML approval. Photos, description, location and type edits require re-review; price/availability edits are immediate. Prior approved version stays public while changes are reviewed; owner can pause immediately | Oct 3 |
| D10 | Reports have reason/optional explanation, reviewed by team before hiding. Rejections show a reason and allow edit/resubmit with reapproval | Oct 3 |
| D11 | All non-archived listings count toward Free 1 / Pro 5 / Max 25. Archive frees capacity. All downgrades at paid-period end retain the most recently created N currently non-archived listings under the new cap, with no owner-choice override; excess deactivate without deletion. Failed Pro/Max renewal falls to Free with one. Retained drafts are not auto-published | Oct 3, Oct 7 |
| D12 | Same core features across tiers; tenant browsing/enquiries free. Pro/Max monthly and annual subscriptions auto-renew with consent, reminders and easy cancellation. Prices configurable; actual amounts decided before launch. Voluntary mid-cycle cancellation has no automatic unused-time refund while paid access continues; refunds required by law/provider/store remain honored | Oct 3, Oct 6–7 |
| D13 | Free browsing; verified sign-in before WhatsApp contact. User sends directly from their own WhatsApp, using a standard prefilled property/time message. No in-app chat or platform-paid enquiry messages | Oct 3 |
| D14 | Society/building, floor and other location details public/searchable; specific house/unit number private. Do not expose private numbers through public content | Oct 3 |
| D15 | Availability reconfirmation within 30 days; reminder beforehand and one-tap confirmation, otherwise pause. Operational updates use push and appear in the app; platform-sent WhatsApp only OTP | Oct 3 |
| D16 | Favourites/shortlists yes. Saved searches and matching-property alerts no. English-only UI; no extra restriction inferred for user-entered description language | Oct 4 |
| D17 | One or two photos required per applicable room/area; relevant area-based sections for non-room properties; separate applicable bathroom/kitchen/balcony/shared-area sections. YouTube links, not video uploads. Floor plan encouraged but optional; any drawing type accepted without explicit drawing-method messaging | Oct 4, Oct 7 |
| D18 | Separate rent, maintenance, deposit, brokerage and maintenance-included flag. Optional lock-in, notice, expected rent-increase fields. Structured amenities with unspecified values. Public “Listing completeness” score. Search: relevance, then completeness among similarly relevant results, then Max > Pro > Free for remaining ties | Oct 4 |
| D19 | Viewing availability: weekly windows plus date exceptions, default 30-minute duration adjustable by operator. Multiple tenants may select one slot. Slot stays available until operator removes it. Final arrangements remain in WhatsApp, outside EML confirmation/control | Oct 3 |
| D20 | Staff self-apply; GPS derives initial PIN; central admin approves. Mapping failures go to central resolution, access pending. Assigned PIN remains fixed until central reassignment. One PIN per staff member, multiple staff per PIN. Central cross-PIN oversight and fallback moderation in unstaffed PINs | Oct 4 |
| D21 | Coordination switch independent of moderation staffing. One responsible staff member per managed property, centrally reassignable. Enquiries to their work WhatsApp, central-admin fallback if unavailable/removed. Assigned staff maintain managed calendars; listers maintain self-managed calendars | Oct 4 |
| D22 | Optional coordination separately charged. Manual bespoke monthly quote with services/fee/timeline, accepted by lister; fixed agreed fee, no fee-change workflow. Prepay month; activate only after confirmed payment and assigned staff; full monthly cycle begins at activation | Oct 3–6 |
| D23 | Coordination auto-renews with prior consent, reminder and easy cancellation. Cancellation/nonpayment ends service at paid-period end. Failed renewal prompts push/in-app payment action; resume only after successful payment plus staff availability confirmation. Central admin controls service transitions | Oct 4–6 |
| D24 | Coordination does not collect/hold tenant rent/deposits, execute tenant refunds, or pay owners. Receiving EML's own quoted service fee is distinct | Oct 1–6 |

## Historical question dispositions

| Original ID | Current disposition |
| --- | --- |
| Q01 | Answered; category/term contract D03 |
| Q02 | Answered D24; EML's own service subscriptions D22–23 are not rent custody |
| Q03 | Superseded: October 1 OTP-for-both replaced by D05 |
| Q04 | Core account and recovery choices D04–07 answered; evidence handling/provider details gated below |
| Q05 | Answered D05–06: Google/Apple precedes phone/OTP, account AND phone cap3, all failures included, existing India midnight reset. G06 resolved; no failure-count question remains |
| Q06 | All-non-archived counting answered D11; no broker workspace D04 |
| Q07 | All downgrade/failed-renewal retention answered D11; newest-created rule supersedes earlier owner-selection option; technical disabled/archive mapping in design |
| Q08 | Lister eligibility, authority declaration, review/edit/report/rejection rules answered D04/D08–10 |
| Q09 | Core parity, cadences, renewal and configurable pricing answered D12; no automatic cancellation proration, with required-refund exceptions, answered D12; actual amounts/provider/terms remain launch configuration G01/G02 |
| Q10 | Nationwide listing reach, PIN service control and English UI answered D02/D16; operator/legal/currency launch configuration G03 |
| Q11 | Staff and property responsibilities answered D20–21; no shared broker team D04 |
| Q12 | Viewing facilitation answered D13/D19; in-app final confirmation explicitly rejected. Rental application collection not approved launch scope |
| Q13 | Original offers/holds/executed lease proposal not approved launch scope; no question outstanding for this build |
| Q14 | Original tenancy renewal/move-out proposal not approved launch scope. Coordination cancellation/handover instead D23 |
| Q15 | Quote/fee/activation/renewal/cancellation answered D22–23. Each accepted manual quote defines its scope; no invented guarantees |
| Q16 | Original tenant rent-calculation/ledger proposal outside active build. Listing advertised monetary fields D18; subscription money G01/G02 |
| Q17 | Original tenant receipt/deposit/settlement ledger outside active build. EML fee confirmation needs verified provider/reconciler design T03 |
| Q18 | Original repairs/emergency service workflow not approved launch scope; do not infer it from coordination |
| Q19 | Recovery and concern-triggered proof collection D07/D08; access, lawful handling and retention need G03/G04 |
| Q20 | Channels/contact routing answered D13/D15/D21; no platform-paid WhatsApp except OTP |
| Q21 | Public/legal/payment terms remain G03; no legal assurances inferred |
| Q22 | Dedicated project/providers/budget remain G02/G05; MFC protected |
| Q23 | Device, capacity, support and recovery targets remain G07 |
| Q24 | Favourites yes; saved search alerts no; English UI; media choices settled D16–17. Unrequested maps/e-signing/dashboards remain outside build |
| Q25 | Whole homes/rooms and commercial direction settled D03; photo minimum/area-based non-room rule answered D17; remaining technical subtype/ranking configuration G08, not a reason to reopen categories |
| Q26 | Listing OTP superseded by passkey action proof D05. Material edit review categories settled D09; technical proof binding T01 |

## Remaining gates, not a new questionnaire

No currently unanswered chat question is asserted here. These are bounded launch inputs or narrowly unresolved details, not permission to invent defaults or reopen settled choices.

- **G01 — Prices and commercial terms:** set Pro/Max monthly/annual currency/tax-inclusive payable amounts before sale; any annual discount must be explicit. Configure EML fee invoicing and disclosures reflecting approved paid-period access, cancellation/no-automatic-proration and mandatory-refund exceptions for Pro/Max; do not invent additional coordination refund promises. No guessed prices, trial or grace period. Managed agreed fee remains fixed
- **G02 — Payment/provider route:** select and approve platform-compliant listing subscription purchase and separately quoted coordination payment/recurring mandate routes; verify current store/provider requirements. Define verified payment evidence and provider reconciliation; failed renewal now falls to Free at paid end under D11. Voluntary cancellation has no automatic prorated refund while paid access continues, but required legal/provider/store refunds are honored. Remaining exception handling and entitlement reconciliation are technical/legal launch configuration, not an unanswered refund-policy question. Provider and actual transactions are not authorized by this document
- **G03 — Operator/legal launch details:** operating entity/contact, jurisdiction-appropriate terms/privacy/consent, eligibility/age, currency display and lawful sensitive-document handling. No universal commercial duration, 11-month legal exemption, or blanket FIR mandate
- **G04 — Private evidence lifecycle:** approve minimal fields, permitted central reviewers, redaction, retention/deletion/holds and secure collection instructions for government ID, property papers and police/alternative evidence. No automatic collection in routine listing flow
- **G05 — Infrastructure and service inputs:** dedicated EaseMyLease test/production targets/region/budget, stable passkey RP domain/app signing associations, WhatsApp sender/templates/cost, push credentials, GPS/PIN provider and actual enabled PIN/work-contact data. Do not access or modify MFC
- **G06 — Resolved 7 October: inclusive OTP counting.** All admitted new attempts consume both account and phone budgets, including definitive failures and ambiguous outcomes. No refunds/free resends. Deduplicate the same intent without an additional send. Earlier recommendations to exempt known pre-dispatch failures are superseded; implementation verification remains T02
- **G07 — Release operations:** supported OS/device matrix, measurable performance/support/backup targets and incident owner; verify both database and Storage recovery
- **G08 — Remaining form/ranking configuration:** the photo rule is answered: one or two images per applicable room/area, with area-based non-room sections and optional floor plan. Finalize the relevant subtype schema, completeness weights and deterministic relevance bands as implementation configuration without changing approved precedence or inventing required nonexistent rooms

- **G09 — Resolved 7 October: returning-login choice.** Returning users may use Google/Apple or an enrolled passkey. Fresh passkey verification remains for listing/specified sensitive actions; OTP remains for new setup, with the approved Google/Apple-before-phone prerequisite. This is the accepted product recommendation, not a claim that one universal industry standard mandates that exact UX

## Technical validation gates

- **T01:** prove native passkeys, required server-verified user verification and action-bound listing proofs on both apps/platforms. Supabase's experimental native support and default preferred UV do not establish mandatory fresh verification. No local biometric boolean or client flag authorizes publication
- **T02:** prove Google/Apple session validation, same-account authenticated phone binding, safe provider identity linking, atomic account-plus-phone counters, inclusive failure accounting, hook/direct-endpoint bypass denial and recovery/session revocation. A provider account must not accidentally become a separate phone-only account; no plaintext OTP, document contents or credentials in logs
- **T03:** prove payment authenticity/idempotency/out-of-order reconciliation, stable monthly boundaries, cancelled mandates and recovery from uncertain provider outcomes before enabling recurring charges
- **T04:** prove PIN/property RLS, private-file serving/cache revocation, public unit-number exclusion and staff revocation with existing tokens

## Explicit corrections preserved

Saved-search approval was corrected to **no**. Floor-plan “must” was corrected to **optional**. The proposed same-app staff section was replaced by **two apps**. An accepted fee-change idea was later overridden by **fixed fee/no change flow**. OTP-for-both was replaced by **passkey actions plus signup/setup OTP**, then refined to **Google/Apple before phone setup and all-inclusive account-plus-phone limits** on October 7. The previous failed-send exemption recommendation is superseded. Appropriate police documentation is a deliberate **EML recovery policy**, not an asserted legal obligation applying to every lost number.

The October 7 downgrade answer explicitly replaces the earlier selectable retained set: all downgrades use newest-created retention, including Max→Pro and paid→Free after failed renewal. History and review/publication safeguards remain.
