# Access and test acceptance

No application tests have run: this repository remains documentation only. The tests below are required implementation evidence, separate from OpenSpec structural validation. Business scope is D01–D24; release inputs are G01–G09 (G06 and G09 are resolved) and technical verification T01–T04.

## Server access matrix

Every cell is a proposed least-privilege implementation of the confirmed responsibility model. “Own” means a live relationship to the exact record; “PIN” means approved current assignment; “responsible” additionally requires property responsibility. App installation/UI role cannot substitute. Central-admin capability is purpose-limited, not universal access to every private document.

| Resource/action | Anonymous | Verified tenant/lister | Regular EML staff | Central admin |
| --- | --- | --- | --- | --- |
| Public approved projection, society/floor | Read | Read | Read | Read |
| Specific unit number/private contact | Deny | Approved purpose only; verified contact handoff | Necessary current scope | Necessary approved scope |
| Draft/proposed listing revision | Deny | Own | PIN review scope | Review scope/fallback |
| Lister editing/archiving | Deny | Own named commands | Only explicit operational command scope; no shared broker workspace | Approved moderation/administration |
| Review/report queue | Deny | Own submission status/reason | Assigned PIN | Cross-PIN/fallback |
| Routine authority evidence | Deny | Own concern case | Only assigned concern-review purpose | Authorized concern-review purpose |
| Recovery government/property/police evidence | Deny | Own secure recovery case as verified by intake flow | Deny normal moderators | Central recovery-review purpose only |
| Favourites | Deny | Own | Own customer account only | No blanket private-favourites access |
| Viewing availability read | Public eligible listings | Read/select | Read | Read |
| Viewing availability write | Deny | Own self-managed listing | Responsible managed property | Approved handover/reassignment |
| Setup OTP budget | Deny setup sends; provider sign-in entry only | Own safe response after verified Google/Apple setup session; no direct counter writes | Same setup account boundary | No OTP values or arbitrary counter resets |
| Passkey action proof | Deny | Own fresh listing/action passkey proof after either permitted ordinary sign-in method | Same current-account/action boundary | No passkey secret access |
| Listing entitlement/billing | Deny | Own summary/purchase/cancel flow | No arbitrary tier grant | Approved billing operations with audit |
| Coordination quote/service | Deny | Own quote/status/cancel request | Assigned necessary operational subset | Quote/payment-backed transition/assignment |
| Staff application | Deny | Own application | Own status | Review/approve/reject |
| PIN/property/coverage assignment | Deny | Deny | Read own; no self-grant | Named audited commands |
| Notifications/device tokens | Deny | Own | Own | No unrestricted inbox access |
| Audit | Deny | Curated own timeline | Necessary PIN/property subset | Approved administrative/security scope |

A Google/Apple-authenticated but phone/passkey-setup-incomplete account may access only its permitted setup/profile flow and public browsing; it is not automatically a verified contact-ready account or staff member. Verify same-user phone binding and generic non-enumerating responses to cross-account phone collisions. Linked provider identities share the server-owned EML quota owner.

A recovery intake must not expose an account's old private data to a claimant before verification. Normal listing proof and recovery evidence have separate grants. Verify both database and Storage/serving authorization; no signed URL or folder name acts as a permanent entitlement.

## Required synthetic actors and adversarial fixtures

Anonymous; tenant A/B; lister A/B (owner, broker, business); one dual-role account; staff applicant; approved PIN-A staff; another PIN-A peer; PIN-B staff; responsible/unassigned staff; revoked staff with unexpired token; central moderator without recovery grant; central recovery reviewer; suspended account. Include pending/approved/proposed/hidden/paused/archived listings, duplicate provider events and stale passkey intents. Use no real phones, identity documents, customer payments or MFC data.

For every exposed relation/view/function/storage route, test valid access plus unrelated IDs, cross-PIN/property references, stale JWT claims, user-editable metadata, protected-column changes, aggregate leakage, and direct API calls bypassing the apps. Check INSERT/SELECT/UPDATE USING+WITH CHECK/DELETE where applicable and service-only EXECUTE grants. Negative results must be explicit, not “zero rows probably means secure.”

## Cross-domain acceptance suites

- **A1 Setup/passkey/recovery:** Google/Apple before phone entry; same-UID phone verification; three inclusive attempts/fourth refusal for both account and phone; shared signup/setup budgets; failed/unknown outcomes never refunded; different-phone same-account and same-phone different-account concurrency; linked-provider switch; Asia/Kolkata rollover; old-intent retry across midnight without another send; direct Auth bypass; wrong actor/listing/revision/purpose; UV missing; cancelled enrollment; lost-phone versus deactivated-number evidence; tenant/lister distinction; secure reset partial failure and replay
- **A2 Publication/discovery:** initial manual approval; private proposed edits while approved version remains public; immediate price update concurrent with content approval; public building/floor but no unit number; concern-only proof; report does not hide automatically; rejection/resubmit; photo caps/floor-plan optional; completeness/tier precedence; private favourite visibility
- **A3 Capacity/subscriptions:** each 1/5/25 boundary under real concurrent transactions; combined categories/devices; create/restore/downgrade races; deterministic newest-created retention without owner choice; failed-renewal Free1; retained draft not published; undefined price disabled; consent/cancel/no automatic proration and required-refund exceptions; signature/duplicate/out-of-order provider events
- **A4 Viewing:** recurring/date-exception/30-minute default; multiple same-slot selectors; removed slot; no exclusive hold; WhatsApp unavailable/cancelled; no sent/confirmed claim; current staff/central/lister routing
- **A5 Staff/coordination:** pending application has no access; GPS failure central resolution; fixed PIN despite travel; one PIN/many staff; central unstaffed moderation; separate coverage switch; responsible property restriction; reassignment reconciles PIN and property responsibilities without cross-PIN orphan access
- **A6 Paid service:** manually evidenced accepted fixed quote; payment before staffing; single activation and activation-based paid cycle; no fee change; consented renewal; cancelled/nonpayment cessation at paid end; duplicate charge protection; resumed payment/staff checks; badge/calendar/contact handover; service fee cannot settle tenant rent
- **A7 Privacy/mobile/operation:** both app binaries; VoiceOver/TalkBack and large text; native secure-storage errors; account switch; private evidence quarantine and warm-cache revocation; push denial/removed recipient; audit rollback; uncertain worker restart; database/object restore; wrong-project preflight

## Requirement traceability

Every named scenario in each requirement is a mandatory acceptance case. Each requirement below has a stable planned test group; implementation should preserve these tags. Added security/concurrency tests above supplement rather than replace the scenarios.

| Requirement | Planned test group | Required scenario cases |
| --- | --- | --- |
| AUTH-01 | T-AUTH-01 | Provider authentication before phone entry; Register after phone verification; Existing passkey path; Returning social sign-in |
| AUTH-02 | T-AUTH-02 | Concurrent final slot; Failure is included; Phone and provider switching; Daily rollover and replay; Direct endpoint bypass; Enclosing Auth operation rolls back |
| AUTH-03 | T-AUTH-03 | Wrong account or revision; Replay and missing verification |
| AUTH-04 | T-AUTH-04 | Provider timeout; Another phone setup |
| AUTH-05 | T-AUTH-05 | Cross-account request; Revoked staff token |
| AUTH-06 | T-AUTH-06 | Tenant recovery; Lister recovery |
| AUTH-07 | T-AUTH-07 | Lost or stolen device; Deactivated or reassigned number |
| AUTH-08 | T-AUTH-08 | Storage locked; Account changes during upload |
| AUTH-09 | T-AUTH-09 | Different provider credential; Phone already bound elsewhere; Session changes during verification |
| LIST-01 | T-LIST-01 | Editable residential default; Commercial term and room type |
| LIST-02 | T-LIST-02 | Routine submission; Reviewer concern |
| LIST-03 | T-LIST-03 | Pending material edit; Price update races with review |
| LIST-04 | T-LIST-04 | Malicious report; Rejected listing corrected |
| LIST-05 | T-LIST-05 | Society search; Contact from public listing |
| LIST-06 | T-LIST-06 | Maintenance included; Unknown amenity |
| LIST-07 | T-LIST-07 | Photo cap; Missing applicable photo; No floor plan |
| LIST-08 | T-LIST-08 | Spoofed file; YouTube link |
| LIST-09 | T-LIST-09 | Stale listing; Concurrent refresh and sweep |
| LIST-10 | T-LIST-10 | Tier tie-break; Irrelevant paid result |
| LIST-11 | T-LIST-11 | Saved listing hidden; Favourite action |
| COORD-01 | T-COORD-01 | Staffed but disabled PIN; Paid listing plan |
| COORD-02 | T-COORD-02 | Quote accepted manually; Change active fee |
| COORD-03 | T-COORD-03 | Payment before staff ready; Activation retry |
| COORD-04 | T-COORD-04 | Approved renewal; Cancelled mandate |
| COORD-05 | T-COORD-05 | Renewal failed; Later payment |
| COORD-06 | T-COORD-06 | Reassignment; End of service |
| COORD-07 | T-COORD-07 | Service receipt; Tenant fund action |
| MOB-01 | T-MOB-01 | Staff app install; Shared account |
| MOB-02 | T-MOB-02 | Assistive technology; Interrupted flow |
| MOB-03 | T-MOB-03 | Lost command response; Permission lost |
| MOB-04 | T-MOB-04 | Push fails; Recipient revoked |
| MOB-05 | T-MOB-05 | Guessed path; Partial evidence upload |
| MOB-06 | T-MOB-06 | Direct API bypass; Warm-cache revoked grant |
| MOB-07 | T-MOB-07 | Audit write failure; Worker retry |
| MOB-08 | T-MOB-08 | Wrong target; Unresolved release gate |
| MOB-09 | T-MOB-09 | Missing restored file; Provider outage |
| PLAN-01 | T-PLAN-01 | Capacity boundary; Mixed categories |
| PLAN-02 | T-PLAN-02 | Last-slot race; Lost response |
| PLAN-03 | T-PLAN-03 | Restore at capacity; Retained unapproved draft |
| PLAN-04 | T-PLAN-04 | Deterministic downgrade; Creation races with downgrade; Failed renewal falls back to Free |
| PLAN-05 | T-PLAN-05 | Unset price; Quoted checkout |
| PLAN-06 | T-PLAN-06 | Cancel renewal; No consent |
| PLAN-07 | T-PLAN-07 | Duplicate or delayed event; Forged upgrade |
| PLAN-08 | T-PLAN-08 | Voluntary mid-cycle cancellation; Required provider or legal refund |
| STAFF-01 | T-STAFF-01 | Application submitted; Preferred PIN injection |
| STAFF-02 | T-STAFF-02 | GPS denied or inaccurate; Staff travels |
| STAFF-03 | T-STAFF-03 | Cross-PIN attempt; Reassign PIN |
| STAFF-04 | T-STAFF-04 | Unstaffed PIN submission; Private recovery evidence |
| STAFF-05 | T-STAFF-05 | Disable future coverage; Unassigned colleague |
| STAFF-06 | T-STAFF-06 | Self promotion; Revocation |
| VIEW-01 | T-VIEW-01 | Recurring exception; Wrong operator |
| VIEW-02 | T-VIEW-02 | Simultaneous selection; Slot removed before handoff |
| VIEW-03 | T-VIEW-03 | WhatsApp opened then cancelled; WhatsApp unavailable |
| VIEW-04 | T-VIEW-04 | Staff removed; Service ends |

## Evidence required before release

Run formatting/analyzer/unit/widget tests, database reset/grants/RLS/constraint tests, Edge/API contracts, actual concurrent transactions, and iOS/Android integration flows for the exact build. Provider tests require approved accounts/destinations. Measure performance against G07, verify current secrets/dependencies and restore both database and object bytes. Reports identify commit, environment, policy/config version, passed/failed/blocked/not-run stages. CLI planning completion never means runtime implementation completion.
