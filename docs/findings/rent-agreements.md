# Rent agreements in the app

Checked 26 December 2026. Not legal advice. A property lawyer should read the wording in `worker/src/services/draft.ts` once before the first real use, in each state where it is used.

## The flow

| Step | Who | What happens |
| --- | --- | --- |
| Ask | Tenant | On a live home: asks for a visit (optional), adds co-tenants by email, fills in their own details, sends the request |
| Join | Co-tenant | Signs in, says yes or no, fills in their own details. Nobody types them for somebody else |
| Choose | Owner | Sees every request side by side and chooses one group. The others wait |
| Write | Owner | Gets the agreement filled in from the home, the last agreement on it and everybody's details, and corrects what is off. Adds joint owners or who signs for them, and the witnesses. Picks who registers it and who does the [police verification](#registration-and-police-verification-are-two-services): a partner broker, two of them, or the owner. What was paid of the deposit comes from the [record of payments](#the-record-of-payments) |
| Agree | Tenants | Read the draft and who does what for which fee, and agree, or ask for a change. Any change to the words, to a broker or to a fee means that everybody reads it again |
| Sign and register | Partner broker, or the owner | Gets the steps for that state, the words everybody agreed to and every field in one place, then adds the signed papers with their number |
| Tell the police | A partner broker, or the owner | Gets what the police ask for, then adds their report. It starts when the agreement is registered and can take longer |
| Keep | Owner and tenants | Open the papers here, and keep one [record of payments](#the-record-of-payments) together. The home is marked rented, and the other requests end |

An agreement made elsewhere can be added too (Agreements > Add one you already have). Its tenants open the papers once they have signed in and said yes.

Nothing is sent to anybody. People see what waits for them when they sign in.

Code: `worker/src/services/` (`rentals.ts` the steps, `law.ts` what each state changes, `draft.ts` the words and the checks, `deposit.ts` the record of payments, `police.ts` the police verification, `fees.ts` what partners ask for, `details.ts`, `papers.ts`, `seal.ts` the encryption), who may see what in `partIn` in `permissions.ts`, screens in `web/src/Rental*.tsx`. Admins and AI assistants have no part in it.

## Registration and police verification are two services

Decided by Aman, 26 December 2026. One broker can do both, two brokers can do one each, or the owner does either.

```text
everybody agreed ──► registration ──► agreement and number are here ──► police verification ──► report is here
                     sees everything,  access ends                      sees no PAN, rent       access ends
                     PAN included                                       or deposit
```

| | Registration | Police verification |
| --- | --- | --- |
| Opens | When the owner hands it over | When the agreement is registered and every tenant has said yes to that person |
| Sees | The agreement, every field with PAN, and the papers | Home, dates, owner, tenants with work, addresses and family member, and the police report. No PAN, rent, deposit, payments or other papers |
| Adds | The signed agreement and what comes with it | The police report only |
| Ends | "It is registered", sent back, or taken back | "It is done" with a report, given back with a note, or somebody else is picked |

- **Tenants say yes to a person, not to a service.** The draft names both brokers and their fees, so agreeing to it is the yes. If the owner picks somebody else after registration, each tenant is asked again, and that person sees nothing before.
- **Fees:** an admin writes down what a partner said, under Waiting > People > Services and fees: a fee for each service, one for both, whether the stamp duty and the state’s charges are in it, and what else it includes. If they are in it, the form says that nothing comes on top. The owner sees it when picking, the tenants with the draft. A running agreement keeps the fee it started with. No money goes through the app. Fees of real partners live in the app, never in this repo.
- **Outside Maharashtra, whoever only registers does not get what only the police ask for** (work, previous address, family member, police station). In Maharashtra the state's own form asks for it.
- **An agreement added from elsewhere** has nobody named. The owner picks somebody, or adds the report under Papers.

### What the police ask for

Read 26 December 2026. The police sites themselves could not be opened from here, so these are blogs of rental services, and they do not agree with each other. Ask the police station before relying on it.

- **Online registration in Pune sends the tenant's details to the police by itself** and gives a police information report ([RoomPin](https://roompin.in/rent-agreement-pune.html), [eRentAgreement](https://erentagreement.com/blog/police-verification-rent-agreement-maharashtra-2027)). The police still point owners to their own form, and both RoomPin and [Cohousy](https://cohousy.com/blog/tenant-police-verification-pune) advise to file it too. So the app keeps the step, and takes either paper as the report.
- **Pune city** uses the [citizen portal](https://citizen.mahapolice.gov.in/Citizen/MH/index.aspx) of the state's police. **Pimpri-Chinchwad**, which covers Hinjewadi and Wakad, has a form of its own ([RoomPin](https://roompin.in/rent-agreement-pune.html)).
- **They ask for** the owner, the flat, the dates, the tenant with workplace and two people who know the tenant. Pimpri-Chinchwad also wants a photo of the owner, a photo and an ID of the tenant, and a code sent to the owner's mobile ([Cohousy](https://cohousy.com/blog/tenant-police-verification-pune)). We keep no photos and no IDs: the broker asks for them directly.
- **What comes back** differs: a certificate to download in Pimpri-Chinchwad, an acknowledgement in Pune city ([Cohousy](https://cohousy.com/blog/tenant-police-verification-pune)).

## The record of payments

One list of the deposit, the rent and anything else. It opens once the owner has chosen the tenants, and nothing in it can disappear without the other side seeing it.

```text
one side writes ──► the other side says ──► yes: both agree ──► a strike needs their yes too
                                        └─► no, with a reason ──► keep it (open disagreement), or strike it out
```

- **Both sides write.** Each line has the amount, day, way and transaction ID, and shows who wrote it and who said what.
- **Nothing is changed or deleted.** A mistake is struck out with a reason, stays readable, and stops counting.
- **The draft reads it.** The deposit in the agreement is what the owner stands behind in the record. Agreeing to the draft is also a yes to the owner's deposit lines in it. If they change while the tenants read, everybody reads again.
- **A removed paper leaves a line** once the agreement is registered: which paper, who, when and why. The file itself is gone.
- **Whoever is in it stays in it.** A tenant who said yes cannot be taken off a registered agreement, and a deal with payments is kept after it ends, for both sides.
- **Partner brokers, admins and AI apps never see it.** We record what people say they paid. We hold no money.
- Payments written before the record existed are copied into it as open lines, each time once, and the old copy stays where it was.

For the exit: a refund and a deduction are two more kinds of line. Give them a minus in `DEPOSIT` in `deposit.ts`; the database needs no change.

Limits: one tenant's yes counts for all tenants, and the record shows whose it was. A tenant added to a registered agreement by mistake cannot be taken off in the app once they said yes.

## Why no Aadhaar number

- UIDAI tells those who verify offline not to collect, use or store the number afterwards, and to keep only masked copies ([UIDAI do's and don'ts](https://www.uidai.gov.in/images/DosandDon_ts_for_Offline_Verification_Seeking_entities.pdf)).
- Those who verify offline now have to register with UIDAI ([Mondaq on the December 2025 amendment](https://www.mondaq.com/india/compliance/1721358/aadhaar-authentication-and-offline-verification-amendment-regulations-2025-strengthening-indias-digital-identity-framework)), and it plans to stop photocopies being taken ([Biometric Update](https://www.biometricupdate.com/202512/india-to-ban-aadhaar-photocopying-as-uidai-moves-to-regulate-private-sector-verification)).
- The registered agreement does not need it from us: each person types their number on the state's site and signs there. The printed agreement shows only verification references.
- So the app asks for the mobile number linked to Aadhaar and the PAN, and refuses an Aadhaar number typed into a text field, by its check digit. Transaction IDs are the one exception: one in ten UPI references would pass for an Aadhaar number.

## Personal data

The main duties of the Digital Personal Data Protection Act and its Rules apply from May 2027: a clear notice and consent, security with encryption and access logs, deletion when the purpose ends, notice of a breach ([Taxmann](https://www.taxmann.com/post/blog/analysis-indias-dpdp-act-and-rules/)). Built in now:

- Consent with a tick, and what each person will see said beside the form.
- Details, terms and papers encrypted with `DATA_KEY` before they reach D1 or KV. PAN shown as `ABCXXXXXXF` to everybody but the person who registers, and not at all to whoever does the police verification.
- Every opening of a paper or of the field sheet is in the history.
- A person deletes their own details. A request that came to nothing is deleted after 30 days, with its papers, unless a payment was written down in it (`sweepClosed` in `papers.ts`).
- Not built: notice of a breach, and deleting a registered agreement in the app. Both are by hand.

## What each state changes

There is no new rent law for all of India. The "Rent Agreement Act 2025" in many blogs does not exist, and the Model Tenancy Act binds only a state that passed its own version ([LawStreet fact check, 3 December 2025](https://lawstreet.co/executive/fact-check-centre-has-not-notified-any-new-rent-law-claims-of-a-new-rent-agreement-act-2025-baseless)). So the draft follows the state the home is in. `law.ts` holds these facts, and a state that is not in it gets no draft.

| State | Kind of agreement | What the draft does because of the law | Signed | Source |
| --- | --- | --- | --- | --- |
| Maharashtra | Leave and licence | Always registered. Who stays on owes double the fee (s. 24(2)), and the Competent Authority decides | Online with Aadhaar | [Rent Control Act 1999](https://www.indiacode.nic.in/bitstream/123456789/15817/1/the_maharashtra_rent_control_act_1999.pdf) |
| Goa | Leave and licence, ₹500 stamp duty (Article 34A) | Identity check and Form I to the police within 5 days. The 1968 Act leaves out homes above ₹2,500 a month first let after 20 April 1994 | Stamp paper | [1968 Act](https://indiacode.nic.in/bitstream/123456789/10061/1/the_goa%2c_daman_and_diu_buildings_%28lease%2c_rent_and_eviction%29_control_act%2c_1968_and_rules.pdf), [stamp duty](https://prsindia.org/files/bills_acts/acts_states/goa/1968/1968GOA17.pdf), [Tenants Act 2024](https://prsindia.org/files/bills_acts/acts_states/goa/2024/Act26of2024Goa.pdf), [Rules 2026](https://teamleaseregtech.com/updates/article/55033/goa-verification-of-tenants-rules-2026/) |
| Karnataka | Rental agreement | Only above ₹3,500 a month, where the Rent Act does not apply | Stamp paper | [Rent Act 1999, s. 2(3)(e)](https://www.indiacode.nic.in/bitstream/123456789/7810/1/34_of_2001_e.pdf) |
| Delhi | Rental agreement | Only above ₹3,500 a month | Stamp paper | [Rent Control Act 1958, s. 3(c)](https://www.advocatekhoj.com/library/bareacts/delhirentcontrol/3.php) |
| Telangana | Rental agreement | Only above ₹3,500 a month. Every lease goes to the Sub-Registrar, short ones too | Stamp paper | [Act 15 of 1960, s. 32(c)](https://www.indiacode.nic.in/bitstream/123456789/8607/1/act_15_of_1960.pdf), [judgment on s. 17(1)(d)](https://future.indiankanoon.org/doc/133044387/) |
| Tamil Nadu | Rental agreement | Registered with the Rent Authority. Deposit over 3 months only if both agree, back on the last day. Owner ends it early only for a reason in s. 21(2). Visits from 7 am to 8 pm. Repairs up to half a month's rent | Stamp paper | [Act 42 of 2017](https://www.indiacode.nic.in/bitstream/123456789/21810/1/2017tn42.pdf) |
| Uttar Pradesh | Rental agreement | Deposit at most 2 months, back on the last day. From 12 months on, reported to the Rent Authority within 2 months. Who stays on owes 2 times the rent, 4 times after two months | Stamp paper | [Act 16 of 2021](https://www.legitquest.com/act/uttar-pradesh-regulation-of-urban-premises-tenancy-act-2021/BBF7) |

- On stamp paper, more than 12 months also needs the Sub-Registrar.
- Left out on purpose: Haryana. Its Act of 1973 covers buildings older than 10 years, allows only one month in advance, and lets only the Controller evict ([PRS](https://prsindia.org/files/bills_acts/acts_states/haryana/1973/1973HR11.pdf)). That needs a draft of its own.
- All other states: nobody has read their law for this, so the app says that it cannot write a draft there.

## Why the clauses say what they say

- **What stands in it counts.** In Maharashtra a written licence agreement is conclusive evidence of what it states (s. 24, explanation b), and the authority looks at no paper beside it ([Bombay High Court, 2026](https://livelaw.in/amp/high-court/bombay-high-court/bombay-high-court-competent-authority-leave-and-license-agreement-533340)). So the deposit is written as it was paid: each payment with its day, amount, way and transaction ID. The form shows where the draft differs from the listing.
- **Handing back.** Common templates let the owner remove tenants without a court. The draft names who decides in that state, and says that nobody is locked out or cut off until there is an order. Essential supply may not be cut (s. 29 in Maharashtra, s. 20 in Tamil Nadu and Uttar Pradesh). An extra clause that acts without a court gets a warning.
- **Ending early.** The Competent Authority acts once the licence has expired. A licence that was ended early counts as expired too ([Bombay High Court, quoting Prakash Kothari](https://www.casemine.com/judgement/in/5608fc2fe4b014971114b945)), and the draft says so.
- **Deposit back.** The agreement names the number of days, what may be kept back, and a written list with bills. Late money costs both sides the same interest.
- **Cash.** The form warns from ₹20,000 on: tax law bars taking or repaying loans and deposits in cash ([s. 185](https://www.incometaxindia.gov.in/w/section-185-79), [s. 188](https://www.incometaxindia.gov.in/w/section-188-79)). Whether a rent deposit counts is a question for a chartered accountant.
- **Tax on the rent.** Above ₹50,000 a month, or with an owner who lives abroad, tenants deduct tax ([Taxmann on s. 393](https://www.taxmann.com/post/blog/tds-on-rent-income-tax-act-2025)). The draft then says so.
- **Who signs.** Every owner, or somebody with a power of attorney, which is named with its date. People who live there without signing are named too.
- **No arbitration clause.** Matters under a rent Act go to the authority the Act names.
- **The words are fixed once everybody agreed.** What a partner files is the text the tenants read, even if the template changes in between.

## Registering in Maharashtra

- Registering is the owner's duty. Without it, what the tenant says about the terms counts until the owner proves otherwise, and the penalty is up to 3 months in prison, up to ₹5,000, or both ([section 55](https://www.advocatekhoj.com/library/bareacts/maharashtrarentcontrol/55.php)).
- Brokers and agents can no longer be official filers: the state cancelled the Authorised Service Providers for leave and licence agreements ([Free Press Journal, 4 September 2025](https://www.freepressjournal.in/amp/mumbai/maharashtra-cancels-authorised-service-providers-for-leave-license-registration)). A partner broker here helps with the form. Each person still verifies themself on the state's site ([e-registration](https://igrmaharashtra.gov.in/Home/eregistration_about)).
- Two witnesses with Aadhaar, according to filing services ([Housewise](https://housewise.in/blog/maharashtra-online-rent-agreement-registration/)). The state's own manual could not be opened.
- Stamp duty is 0.25% of the rent for the whole term plus 10% a year on a refundable deposit. Registration is ₹1,000 in municipal corporation areas and ₹500 elsewhere ([Hexahome](https://www.hexahome.in/blog/guides/leave-and-licence-registration-mumbai-pune-online/)). A registered agreement of December 2026 matches it: 11 months at ₹35,000 with a ₹70,000 deposit was charged ₹980 duty, ₹500 registration and ₹300 handling.

## Not verified

- No agreement from this draft has been registered or stamped yet, in any state.
- No police form has been filled in from this sheet yet, and no partner broker has used it.
- Maharashtra: the text of Article 36A on stamp duty (only the sources above), and which fields the state's form asks for.
- Goa: from which day the 5 days for Form I run.
- Karnataka: the ₹3,500 is a limit on the "standard rent" and holds for the larger cities (₹2,000 elsewhere). The draft uses the higher number.
- Tamil Nadu: the deadline for the Rent Authority. It stands in the Rules, which were not read.
- Stamp duty outside Maharashtra and Goa. The app gives no number there and sends people to the stamp office.
