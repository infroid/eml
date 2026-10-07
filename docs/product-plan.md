# Product plan

Reconciled 7 October 2026. This is the narrative overview of the [current specification](../openspec/changes/establish-easemylease-foundation/proposal.md), not a second competing requirements source. See the [decision register](../openspec/changes/establish-easemylease-foundation/business-questions.md) and [remaining points](../openspec/changes/establish-easemylease-foundation/remaining-points.md).

## People and apps

The customer app supports browsing/enquiring and listing from the same account. Eligible listers include owners, authorized brokers and property-management businesses, with role/brokerage disclosure. Listings are independently account-managed; no shared broker staff workspace or team billing.

The separate EML staff/admin Flutter app handles staff applications, manual reviews, PIN assignments, coordination quotes/status and property responsibility. Both apps share Supabase/reusable code. Installing the staff app grants no privileges. English is the launch UI language; user-entered descriptions have no additional inferred language restriction.

## Create and maintain a listing

1. Choose residential whole home/individual room or a commercial subtype. Keep residential and commercial forms/search clearly distinct. Residential term initially 11 calendar months, editable; commercial term explicit without invented legal standards
2. Enter structured relevant property fields, including separate rent/maintenance/deposit/brokerage and maintenance-included flag. Optional lock-in, notice and expected rent increase are descriptive listing fields, not EML-executed contract terms
3. Add one or two photos for every applicable room/area, with bathroom/kitchen/balcony/shared-area sections. YouTube links are supported; uploaded videos are not. Floor plan encouraged but optional; any drawing type accepted without drawing-method messaging. Non-room properties use relevant area-based sections rather than nonexistent rooms
4. Make an authority-to-list declaration. Routine submission does not require government ID/property registration; reviewers may ask for purpose-specific proof if they find concern
5. Confirm the listing with a fresh server-verified passkey action and submit for manual EML review. A phone/passkey identity is not proof of property title
6. Once approved, expose only the reviewed public projection. Content edits to photos/description/location/type await re-review privately while the approved version stays public; authorized price/availability edits are immediate. The lister can pause immediately
7. Reconfirm availability within 30 days following a reminder; otherwise the listing pauses. One-tap reconfirmation does not bypass review, plan disabling or admin hiding

Reports enter team review before any hiding. Rejections show reasons and permit edit/resubmit with reapproval. Nationwide submissions without assigned PIN staff go to central moderation.

## Discovery and contact

Browsing is free. Public location includes society/building, floor and approved other details, enabling society-specific search; specific house/unit number stays private, including in photos/text. Contacts/private evidence are not exposed publicly.

Search applies filters/relevance first, completeness among similarly relevant results next, and Max > Pro > Free only for remaining ties. “Listing completeness” is visible to listers/tenants and measures relevant supplied information, not quality or title verification. Favourites/shortlists are private account features. Saved searches/matching-property alerts are explicitly excluded.

Opening WhatsApp contact requires verified sign-in but no paid tenant plan. Self-managed enquiries go to the lister. Managed enquiries go to the responsible staff's designated work WhatsApp, with central-admin fallback if unavailable/removed. The user sends directly from their own WhatsApp; platform-sent WhatsApp is OTP only.

## Viewing availability, not an in-app booking system

Listers maintain self-managed availability; responsible staff maintain managed availability. Use weekly recurring windows, date exceptions, default 30-minute slots with adjustable duration. Multiple people may select one slot for a group viewing; selection never reserves exclusive inventory. The slot stays offered until removed by its operator or the window passes.

Selection prepares a standard property/time WhatsApp request. Final discussion and arrangements happen outside EML. No in-app confirm/decline/completed-booking controls and no claim that opening WhatsApp means the message was sent or the visit confirmed.

## Listing plans

Free/Pro/Max allow 1/5/25 non-archived listings, including drafts, rejected, paused and pending review across both categories. Archiving frees capacity. Same core features; the approved remaining-tie search order is the specific tier preference.

Pro/Max monthly/annual subscriptions auto-renew with consent, reminders and easy cancellation. Prices remain configurable with approved actual amounts before sale. All downgrades take effect at paid-period end: the most recently created N currently non-archived listings remain enabled with no owner-choice override, and excess deactivate without deletion. Failed Pro/Max renewal falls back to Free with one retained listing. Voluntary mid-cycle Pro/Max cancellation stops renewal without automatic unused-time proration; paid access continues to the period end and legally/provider/store-required refunds are still honored. Retaining a draft does not publish it. The internal disabled/archive representation preserves both counting and history.

## EML staff and coordination

Staff self-apply. GPS-to-PIN mapping supplies initial PIN; mapping failure/inaccuracy goes to central resolution with access pending. Central approval fixes one assigned PIN until central reassignment; many staff may share a PIN. No continuous location-driven permissions. Central admins have authorized cross-PIN oversight and moderation fallback.

Coordination availability is a separate central switch per PIN, independent of staff moderation coverage. One responsible staff member is assigned per managed property. Central admin controls entry/exit and reassignment, with live backend scope checks.

A lister expresses interest; EML manually prepares a quote specifying services, fixed monthly fee and timeline based on location/staff availability. Lister approval is recorded, not assumed to require automated in-app acceptance. Service is prepaid and activates only after confirmed payment and responsible staff assignment; the full month begins at activation. The agreed fee does not change and no fee-change workflow is included.

Coordination auto-renews with prior consent, reminder and easy cancellation. Cancellation/nonpayment stops service at current paid-period end. Failed renewal sends push/in-app payment prompts; resumption needs successful payment and staff availability. Handover updates managed badge/contact/calendar responsibility without deleting listings/history. EML's service fees are distinct from tenant rent/deposit money, which EML does not collect/hold/refund/pay out.

## Authentication and exceptional recovery

Google or Apple authentication establishes the EML account before the person enters a phone number or requests WhatsApp setup OTP. Phone verification and passkey enrollment stay on that same account. Passkeys remain for listing/sensitive-action verification with OS biometrics or PIN/passcode; returning users may choose Google/Apple or an enrolled passkey without routine OTP. Signup/new-device setup share all-inclusive limits of three attempts per account AND per phone/day, resetting at midnight Asia/Kolkata. Failed and unknown sends count; the same transport retry cannot count or send twice. Changing phones or linked provider identities cannot create another account allowance.

If all passkeys and the old number are inaccessible, central admin handles exceptional recovery: tenant government ID; lister government ID plus property registration document. Lost/stolen phone/SIM additionally requires appropriate police documentation; deactivated/reassigned numbers allow central-admin alternative evidence. This is EML's security policy, not a universal Indian legal FIR requirement. It does not authorize real document collection before secure intake/privacy gates or impose recovery documents on routine listings.

## Launch discipline

Use private evidence, auditable commands, accessible/error-aware screens, and push plus in-app operational updates. Keep remaining policy choices, commercial configuration and technical proof separate. Original applications/leases/tenant-ledgers/repairs/inspections were not established as approved launch scope; do not implement them as a consequence of a broad “coordination” label.
