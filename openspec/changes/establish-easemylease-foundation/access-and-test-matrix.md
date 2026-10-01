# Access, acceptance, and regression matrix

This is a proposed implementation test contract. No application tests have run because there is no app/backend implementation yet. OpenSpec parsing checks are recorded separately and are not substitutes for these tests. Final actor/approval choices remain Q11; stricter denial applies until approved.

## 1. Access matrix

`Own` means a live verified relationship to the exact target, not a selected role or matching name. `Scoped` means live membership plus property assignment plus required purpose. `Command` means a named server transaction, not direct protected-column editing. Administrator access is organization/purpose limited, never automatic unrestricted access to sensitive documents.

| Resource/action | Anonymous | Applicant/tenant | Verified owner/lister | Assigned coordinator | Authorized administrator |
| --- | --- | --- | --- | --- | --- |
| Published sanitized listing | Read | Read | Read | Read | Read |
| Private property/address | Deny | Approved confirmed-visit/lease subset | Own | Scoped | Approved scope |
| Draft listing/media | Deny | Deny unless own lister relationship | Own edits/commands | Approved on-behalf scope | Approved moderation scope |
| Primary lister, quota owner, verified badge | Deny | Deny | Request only; no direct write | Command if policy allows | Audited command |
| Listing OTP | Deny | Only if accountable lister | Own bound challenge | No substitution for lister | No OTP/code visibility |
| Plan/counter | Deny | Own safe summary | Own safe summary | No general edits | Approved plan command; no code visibility |
| Application/consent | Deny | Own submission; each adult own sensitive data | Necessary approved review fields | Scoped review purpose | Approved review purpose |
| Lease/contract documents | Deny | Own explicit party scope | Own permitted contractual scope | Scoped responsibility | Authorized purpose |
| Identity/authority evidence | Deny | Own, if collection approved | No automatic applicant access | Explicit review grant | Explicit logged grant |
| Occupants/company representatives | Deny | Approved tenancy/self subset | Approved property subset | Scoped necessary subset | Approved purpose |
| Charges/receipts/deposits | Deny | Own contractual subset; evidence submission | Own approved summary | Approved reconciliation commands | Approved correction commands |
| Maintenance/inspection | Deny | Own relevant tenancy/shared findings | Own appropriately redacted subset | Scoped operations | Authorized organization scope |
| Restricted staff notes | Deny | Deny | Deny unless intentionally shared | Scoped | Authorized scope |
| Invitations/staff assignments | Deny | Own accept/reject only | Approved property invitations | No self-grants | Approved grant/revoke commands |
| Audit | Deny | Curated own timeline | Curated property timeline | Scoped operational history | Approved full audit, still no secrets |
| Notifications/devices | Deny | Own inbox and device registration | Own | Own | No blanket private-inbox access |

Object download repeats the same purpose/scope check. For immediately revocable evidence, use live-authorized serving with verified cache behavior; bearer signed links alone do not establish immediate revocation. Downloaded copies cannot be recalled. Exports must remove unrelated parties' private fields.

## 2. Required test actors and fixtures

Create synthetic fixtures for unauthenticated user, applicant A/B, tenant A/B, owner A/B, a multi-role owner/tenant, assigned manager, unassigned manager, revoked manager, organization A/B administrators, suspended account, expired invitation, and proposed commercial entity/authorized representative. No real phones, identity scans, provider credentials, or MFC data.

For each protected resource, exercise authorized access, unrelated ID, cross-property composite IDs, stale token/assignment, changed actor, direct Data API/RPC/Storage calls, protected-column update, and aggregate/count leakage. Run `INSERT`, `SELECT`, `UPDATE` (including `USING` and `WITH CHECK`), and `DELETE` policy tests as applicable. Views/functions/storage paths receive independent negative tests.

## 3. Requirement-to-test map

Each row refers to all WHEN/THEN scenarios in that requirement as the minimum acceptance suite. Test IDs are stable planning IDs; implementation should name tests or tags accordingly.

| Requirement IDs | Test group | Additional boundary cases / evidence |
| --- | --- | --- |
| AUTH-01 | T-AUTH-SIGNIN | Correct/invalid/expired/reused OTP; generic unknown-account response; no ownership/staff/listing grant from sign-in |
| AUTH-02 | T-OTP-BUDGET | First 3 allowed, 4th rejected; parallel final slot; new resend vs identical retry; signup rollback; device/account recreation per Q04; day rollover in approved timezone |
| AUTH-03 | T-OTP-PURPOSE | Sign-in code rejected as listing proof; wrong actor, phone, listing, purpose, revision; expired/exhausted challenge; concurrent consume/replay; material edit invalidation |
| AUTH-04 | T-OTP-DELIVERY | Forged/replayed hook; target phone-change payload; accepted/failed/unknown dispatch; no unapproved SMS; direct Auth bypass; separate attempt/cooldown limits |
| AUTH-05 | T-AUTH-SCOPE | Cross-owner/tenant/org denial; stale JWT after revoke; multi-role account target checks; caller-supplied role ignored |
| AUTH-06 | T-INVITATIONS | Wrong recipient, expired/revoked token, double accept, scope substitution, self-escalation, bootstrap restriction |
| AUTH-07 | T-SESSION | Secure-store failure/rotation; logout/account-switch pending requests; suspended user; cache/device-token cleanup |
| LIST-01 | T-CATEGORY | Residential default 11 calendar months; override saved/reloaded; category switch; explicit commercial term; cross-property key rejection |
| LIST-02 | T-PUBLICATION | Missing proof/authority, stale review revision, changed listing vs executed lease, illegal transition |
| LIST-03 | T-VISIBILITY | Paused/archived direct links and search; agreement expiry badge; no tier implies service |
| LIST-04 | T-MEDIA-MODERATION | Spoofed MIME, oversized content, EXIF/private evidence rejection, report privacy/abuse, review audit |
| LIST-05 | T-DISCOVERY | Category/filter consistency, cursor pagination, private count leakage, confirmed/cancelled visit directions |
| PLAN-01 | T-PLAN-BOUNDARIES | Free 1/2, Pro 5/6, Max 25/26; residential/commercial combined count; same-person multi-role/device |
| PLAN-02 | T-PLAN-CONCURRENCY | Many concurrent create calls at boundary; same-key replay; same-key changed-payload mismatch; no orphan/partial slot |
| PLAN-03 | T-PLAN-TRANSFERS | Restore at full capacity; transfer to full owner; stable lock ordering/deadlock retry; archive keeps tenancy |
| PLAN-04 | T-PLAN-CHANGE | Create vs downgrade race; effective timestamp boundaries; approved retained-set fallback; history preserved |
| PLAN-05 | T-PLAN-SOURCE | Forged client upgrade/webhook; replay/stale provider event once approved; no invented checkout/price |
| LIFE-01 | T-VIEWINGS | Reschedule concurrency, withdrawal notification, private directions, cancelled/outdated visit |
| LIFE-02 | T-APPLICATION | Approval without hold, other-party consent denial, withdrawal/review race, private notes |
| LIFE-03 | T-INVENTORY | Overlapping accepts; expiry vs conversion; adjacent terms; renewal conflict; stale sweep cannot release lease |
| LIFE-04 | T-PARTIES | Occupant vs liable party; company vs individual; representative revoked; no implicit sign/consent authority |
| LIFE-05 | T-ACTIVATE | Missing execution/handover; duplicate activation; terms snapshot immutability; one allocation conversion |
| LIFE-06 | T-COORDINATION | Plan vs service distinction; self-managed owner workflow; pending agreement; no money movement |
| LIFE-07 | T-RENEWAL | Successor conflict; notice request vs actual termination; no invented fees; date-boundary review |
| LIFE-08 | T-RELATIONSHIP-CHANGE | Mid-lease ownership/representative changes; historical document separation; preserved actor audit |
| LIFE-09 | T-CLOSURE | Disputed deductions block finalization; archive preserves rights; inventory turnover gate |
| FIN-01 | T-MONEY-BOUNDARY | Minor units/currency; external-record labels; no rent/refund/payout execution endpoint |
| FIN-02 | T-CHARGES | Duplicate/backfill/cross-schedule-version generation; short month/leap year; explicit proration; amendment keeps posted history |
| FIN-03 | T-RECEIPT-VERIFY | Uploaded evidence leaves balance unchanged; concurrent verification posts once; actor policy |
| FIN-04 | T-ALLOCATE-REVERSE | Parallel partial payments; incompatible lease/currency; bounded sums; reversal/replacement and stale command |
| FIN-05 | T-DEPOSIT | Deposit not applied to rent; approved deduction evidence; externally recorded refund labels |
| FIN-06 | T-DISPUTE | Visible disputed amounts; correction replay; no silent final settlement |
| FIN-07 | T-SUMMARIES | Reconcile detail/summary; owner/org isolation; no invented net payout; unverified/disputed separation |
| OPS-01 | T-MAINTENANCE | Tenant/property authorization; approved urgency wording; no false dispatch promise; private notes |
| OPS-02 | T-EXPENSE-APPROVAL | Quote/ceiling changed; rejection; emergency exception approval evidence; stale approval |
| OPS-03 | T-INSPECTION | Immutable acknowledged version; before/after comparison; acknowledgment not liability |
| OPS-04 | T-HANDOVER | Service ends with open repair/lease; responsible handover; revoked staff loses access |
| OPS-05 | T-DOCUMENT-ACCESS | Guessed path, owner without identity-document grant, warm CDN/device-cache revoke, authorized serving and logged purpose |
| OPS-06 | T-UPLOAD | Interrupted upload, quarantine, spoofed MIME/actor, orphan cleanup, executed version no overwrite |
| OPS-07 | T-PRIVACY | Active-lease deletion request, retention/legal holds, export redaction, approved deletion evidence |
| MOB-01 | T-ROUTING | Cold/warm protected links; duplicate/expired invite; sign-in/back navigation; role shell does not authorize |
| MOB-02 | T-ACCESSIBILITY | VoiceOver/TalkBack, large text, contrast/touch targets; errors/focus; picker cancel/process death; OTP paste |
| MOB-03 | T-OFFLINE | Lost response and same-key retry; stale cached view; no queued consequential action; permission loss |
| MOB-04 | T-NOTIFICATION | Provider failure, revoked recipient, duplicate delivery event, account-switched device, tap reauthorization |
| MOB-05 | T-ATOMIC-JOBS | Rollback on audit/outbox failure; worker restart; stable business keys; dead-letter and sanitized logs |
| MOB-06 | T-SECURITY | Direct table/RPC/view/Storage bypass; PUBLIC execute denial; secret/log scan; unsafe metadata |
| MOB-07 | T-RELEASE-TESTS | Exact-revision unit/widget/RLS/function/integration suite; concurrency evidence; report skipped tests honestly |
| MOB-08 | T-ISOLATION-RELEASE | Wrong-project preflight; unresolved question feature disabled; no MFC access; dependency/store/config review |
| MOB-09 | T-RECOVERY-OPS | Database + object restore hashes; missing file failure; OTP outage; job lag; approved RPO/RTO evidence |

## 4. Cross-purpose OTP budget decision tests

Once Q05 is answered, add the chosen suite as a required release gate:
- **Shared budget:** two sign-in sends plus one listing send exhaust the day; the next send of either purpose is denied. Reverse purpose order and run both requests concurrently at the final slot
- **Separate budgets, only if explicitly chosen:** prove the exact owner-approved per-purpose limits and make UI wording unambiguous; never describe it as a shared maximum of three
- Both: tested timezone rollover, server-vs-device clocks, failed/unknown counting, account/target key behavior, identical hook retry, listing proof verification attempts, provider timeout reconciliation

## 5. Quality gates and evidence

1. Local migration reset, constraints, grants, RLS, function unit/contract tests with synthetic actors
2. Dart formatting/analyzer, unit/widget tests, typed API contract tests, dependency/secret scans
3. Real concurrent transaction tests for quotas, allocations, financial sums, proof consumption, and effective entitlement changes
4. iOS and Android integration journeys including cancellation, process interruption, network loss, offline state, large text, and permission denial
5. Staging provider delivery tests only after approval, with no secrets/OTP contents in artifacts
6. Controlled pilot walkthrough: owner/lister → applicant → responsible operator → active lease → repair → notice → external settlement record/closure, repeated for approved residential/commercial variants
7. Production release: all relevant questions resolved, exact target verified, security review, migration/rollback, database/object recovery drill, and approved operations/store/privacy gates

Do not report the whole product as passing if only OpenSpec parsing or focused tests have run. Each test report identifies revision, environment, actor fixtures, policy answers used, commands, results, and blocked/not-run checks.
