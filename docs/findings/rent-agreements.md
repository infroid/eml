# Rent agreements in the app

Checked 26 December 2026. Not legal advice: a Maharashtra property lawyer should read the wording in `worker/src/services/draft.ts` once before the first real use.

## The flow

| Step | Who | What happens |
| --- | --- | --- |
| Ask | Tenant | On a live home: asks for a visit (optional), adds co-tenants by email, fills in their own details, sends the request |
| Join | Co-tenant | Signs in, says yes or no, fills in their own details. Nobody types them for somebody else |
| Choose | Owner | Sees every request side by side and chooses one group. The others wait |
| Write | Owner | Gets the agreement filled in from the home, the last agreement on it and everybody's details, and corrects what is off |
| Agree | Tenants | Read the draft and agree, or ask for a change. Any change to the words means that everybody reads it again |
| Register | Partner broker, or the owner | Gets the draft and a field sheet for the state's form, then adds the registered papers with their number |
| Keep | Owner and tenants | Open the papers here. The owner writes down payments with their transaction IDs, and the tenants see the same list. The home is marked rented, and the other requests end |

An agreement made elsewhere can be added too (Agreements > Add one you already have). Its tenants open the papers once they have signed in and said yes.

Nothing is sent to anybody. People see what waits for them when they sign in.

Code: `worker/src/services/` (`rentals.ts` the steps, `draft.ts` the words and the gaps, `details.ts`, `papers.ts`, `seal.ts` the encryption), who may see what in `partIn` in `permissions.ts`, screens in `web/src/Rental*.tsx`. Admins and AI assistants have no part in it.

## Why no Aadhaar number

- UIDAI tells those who verify offline not to collect, use or store the number afterwards, and to keep only masked copies ([UIDAI do's and don'ts](https://www.uidai.gov.in/images/DosandDon_ts_for_Offline_Verification_Seeking_entities.pdf)).
- Those who verify offline now have to register with UIDAI ([Mondaq on the December 2025 amendment](https://www.mondaq.com/india/compliance/1721358/aadhaar-authentication-and-offline-verification-amendment-regulations-2025-strengthening-indias-digital-identity-framework)), and it plans to stop photocopies being taken ([Biometric Update](https://www.biometricupdate.com/202512/india-to-ban-aadhaar-photocopying-as-uidai-moves-to-regulate-private-sector-verification)).
- The registered agreement does not need it from us: each person types their number on the state's site and signs there. The printed agreement shows only verification references.
- So the app asks for the mobile number linked to Aadhaar and the PAN, and refuses an Aadhaar number typed into a text field, by its check digit. Transaction IDs are the one exception: one in ten UPI references would pass for an Aadhaar number.

## Personal data

The main duties of the Digital Personal Data Protection Act and its Rules apply from May 2027: a clear notice and consent, security with encryption and access logs, deletion when the purpose ends, notice of a breach ([Taxmann](https://www.taxmann.com/post/blog/analysis-indias-dpdp-act-and-rules/)). Built in now:

- Consent with a tick, and what each person will see said beside the form.
- Details, terms and papers encrypted with `DATA_KEY` before they reach D1 or KV. PAN shown as `ABCXXXXXXF` to everybody but the person who registers.
- Every opening of a paper or of the field sheet is in the history.
- A person deletes their own details. A request that came to nothing is deleted after 30 days, with its papers (`sweepClosed` in `papers.ts`).
- Not built: notice of a breach, and deleting a registered agreement in the app. Both are by hand.

## Registering in Maharashtra

- Brokers and agents can no longer be official filers: the state cancelled the Authorised Service Providers for leave and licence agreements ([Free Press Journal, 4 September 2025](https://www.freepressjournal.in/amp/mumbai/maharashtra-cancels-authorised-service-providers-for-leave-license-registration)). A partner broker here helps with the form. Each person still verifies themself on the state's site ([e-registration](https://igrmaharashtra.gov.in/Home/eregistration_about)).
- Stamp duty is 0.25% of the rent for the whole term plus 10% a year on a refundable deposit. Registration is ₹1,000 in municipal corporation areas and ₹500 elsewhere ([Hexahome](https://www.hexahome.in/blog/guides/leave-and-licence-registration-mumbai-pune-online/)). A registered agreement of December 2026 matches it: 11 months at ₹35,000 with a ₹70,000 deposit was charged ₹980 duty, ₹500 registration and ₹300 handling.
- The owner has to register it. Not checked in the Act itself: the penalty (reported as up to 3 months or ₹5,000, section 55).

## What the draft says differently from a common template

- **Handing back.** Common templates let the owner remove tenants without a court. The draft follows section 24 of the [Maharashtra Rent Control Act](https://www.indiacode.nic.in/bitstream/123456789/15817/1/the_maharashtra_rent_control_act_1999.pdf): the owner applies to the Competent Authority, and the fee is doubled for each day of staying on.
- **Costs.** One clear line on who pays for registration: the owner, the tenants, or half each.
- **Deposit.** Bank transfer is the default. Section 185 of the Income-tax Act 2025 bars taking loans and deposits of ₹20,000 or more in cash ([Income Tax Department](https://www.incometaxindia.gov.in/w/section-185-79)). Whether a rent deposit counts is a question for a chartered accountant, so the form warns and does not refuse.

## Open

- The draft is for Maharashtra only. Another state needs its own wording and costs.
- How many witnesses the state asks for, and the exact address of its form, are not verified.
