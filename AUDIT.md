# Audit: from finding a home to getting the deposit back

26 December 2026, on `master` at `0bc2d11`. Question: how smooth is EaseMyLease for an owner and a tenant, from search to exit?

## In short

- **Search to registration is well built.** Everybody types only their own details, all tenants agree to the same version, and the broker sees data only while registering.
- **It stops at registration.** There is no notice, renewal, handover or deposit refund. A registered agreement never ends in the app.
- **Nobody is told when it is their turn.** One deal has 9 handoffs, and the app sends 0 messages.
- **It has no users yet.** Agreements went on at about 20:30 UTC today (`/api/health` says so), but the live site shows 0 homes.

```text
 FIND        ASK & CHOOSE     AGREE        REGISTER       MOVE IN       LIVE THERE        LEAVE
 good        good             good         good           being built   thin              missing
 0 homes     asks too much    1 owner,     broker drops                 only the owner    no notice, renewal,
 live        too early        no witness   out too soon                 writes payments   handover or refund
   └────────────────── nobody is told when it is their turn ──────────────────────────────────┘
```

## What really needs doing

Ordered by how much it blocks. Size: S, M or L compared with each other.

| # | Action | Why it cannot wait | Size | Who |
| --- | --- | --- | --- | --- |
| 1 | Email the person whose turn it is | A deal stalls until somebody happens to sign in | M | **Aman's yes**, plus a mail account |
| 2 | One deposit and payments account that both sides confirm, where nothing disappears | Today the owner can delete a deposit payment, and the tenant sees no trace of it | M | New work |
| 3 | Leaving: notice, handover, deductions, refund, end | This is where owners and tenants fall out, and the app has nothing for it | L | New work, after 2 |
| 4 | Renewal for the people who already live there | They cannot renew in the app: a rented home takes no requests | M | New work |
| 5 | Ask a tenant for 4 details first, the other 11 once chosen | PAN and a family member are asked for before the owner has said a word | S | New work |
| 6 | Close four dead ends ([list](#dead-ends)) | Each one leaves somebody stuck, or shows a wrong state | S | New work |
| 7 | Witnesses, joint owners, power of attorney, people who live there without signing, deposit paid in parts, refund days, Goa | Registration needs some of these, and the form has no place for them | M | Being built: "Strengthen rent agreements under Indian law" |
| 8 | Let the partner broker add the police report after registration | The broker loses access the moment the agreement is registered | S | **Aman's yes**: it widens who can open an agreement |

Everything else in this file is a suggestion and can wait.

## Findings by stage

"Tried" means that I did it on a local copy with made-up people. "Read" means that I read it in the code.

### 1. Find a home

- The live site has 0 open homes, because the only real one is rented (tried). No feature fixes that. The first owners do.
- An owner has to publish a phone number or link a rival portal before review, even though tenants can now ask in the app (tried; `listings.ts:164`). The page then sends people to that portal, above our own button.
- Lock-in, notice and who pays the maintenance are optional on a listing, so a tenant may first read them in the draft. *Suggestion:* ask the owner for them before review, and show "what it costs to move in" (rent, deposit, share of registration). `costs()` in `draft.ts` already works out the last part.

### 2. Ask and choose

- Sending a request needs 15 details. The owner sees 4 of them: name, age, work and mobile number (tried).
- When an owner marks the home rented by hand or removes it, waiting requests stay open. The owner can even choose a tenant for a removed home (tried).

### 3. Agree on the draft

- One owner fits. Joint owners do not, nor does an owner abroad who signs through a power of attorney (read).
- Money paid before registration cannot be written down (tried, refused). A deposit paid in two parts does not fit either: the terms take one reference and one date.
- Goa is on the site, but the draft is for Maharashtra only. An owner in Goa finds out after choosing a tenant, and cannot go on (tried). Covered by action 7.

### 4. Register

- The field sheet has no place for the two witnesses that filing services ask for ([Housewise](https://housewise.in/blog/maharashtra-online-rent-agreement-registration/), [Landeed](https://web.landeed.com/products/maharashtra/leave-and-licence-registration)).
- The partner broker's fee is not shown to anybody, and the time of the fingerprint visit has no place (read).
- After registration the broker gets "not found", so the police report is left to the owner (tried).
- Wrong facts in a registered agreement cannot be corrected, and one added by mistake cannot be removed (tried).

### 5. Move in

- Nothing exists on `master`. The steps for each listing, with a person and a due day, are being built in "Add move-in steps per listing".
- *Suggestion:* record the condition on day one, with meter readings, keys and dated photos that both sides confirm. Every deduction at the end is measured against it.

### 6. Live there

- Only the owner can write down payments. A tenant can neither add nor confirm one (tried).
- The owner can delete a payment, and even the registered agreement itself. The tenant then sees neither (tried).
- A tenant who claims house rent allowance needs the owner's PAN once rent passes ₹1,00,000 a year ([Form 124](https://blogs.mittiyo.com/mittiyo/income-tax-act-2025-tenants-form-124-form-141/)). That is ₹8,334 a month, so nearly everybody. The app hides the PAN and gives no receipt. *Suggestion:* a rent receipt that shows it once the owner agrees.
- Above ₹50,000 a month the tenant has to deduct 2% tax (same source, resident owners only). *Suggestion:* one line in the draft when the rent is that high.
- Repairs have no place. *Suggestion:* a simple list with photos, later.
- The database can be restored for 7 days, and stored papers have no backup of ours. *Suggestion:* a "Download everything" button for both sides.

### 7. Leave

- No notice, last-day reminder, handover, deduction, refund or end (tried: every such step answers "no such step").
- An agreement that ended in November 2025 still says "Registered" today, and its former tenant still sees the owner's phone number (tried).
- A refund cannot be written down: the list knows only money coming in (tried).
- The owner can put the home back on the site while tenants live there, without review. It then shows the old "ready" date (tried).

### Dead ends

Together these are action 6:

1. Marking a home rented, or removing it, should close the requests that wait for it.
2. Adding an existing agreement leaves a live home on the site, and the same one can be added twice.
3. In-app requests should count as a way to reach the owner.
4. An owner should be able to correct or remove an agreement they added by hand.

## How the stay and the exit should work

```text
registered ──► living there ──► leaving ──► handed over ──► settled ──► closed
                    │            notice or    readings,       refund      phone number hidden,
                    │            last day     keys, photos    confirmed   papers stay
                    └──► renew: same people, last terms, new draft, home stays off the site
```

**The deposit account.** One line for each movement. A mistake is struck through and never deleted, and both sides confirm each line. It is settled when the balance is zero and both have said yes.

| Example | Amount | Balance |
| --- | --- | --- |
| Token paid by UPI | + ₹15,000 | ₹15,000 |
| Rest of the deposit | + ₹45,000 | ₹60,000 |
| Deduction: broken window, with photo and bill | − ₹3,000 | ₹57,000 |
| Refund by bank transfer | − ₹57,000 | ₹0, settled |

- **A tenant can dispute a deduction.** The undisputed part is still returned on time. We show both sides and do not judge.
- **The refund date comes from the agreement.** Today's draft names no number of days (action 7 adds it).
- **No cash refunds of ₹20,000 or more.** [Section 188](https://www.incometaxindia.gov.in/w/section-188-79) of the Income-tax Act 2025 bars them for deposits. Whether a rent deposit counts is a question for a chartered accountant.
- **We never hold the money.** Collecting it and passing it on makes us a payment aggregator, which needs RBI approval and ₹15 crore net worth ([RBI](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896)). A UPI link with the amount filled in does the job.
- **Moving out reuses the move-in steps**, in reverse: society app access closed, keys back, meters read. That thread stores its steps so that this needs no database change.

## Emails, the cheapest big win

- **Only to people in the deal, only when it is their turn.** The mail says "Your draft is ready", with a link. No names, amounts or papers, and no marketing.
- **The 9 handoffs:** visit asked, visit answered, co-tenant added, request sent, chosen, draft ready, everybody agreed, handed to the broker, registered. Then reminders for rent day, 60 days before the end, and the refund date.
- **Cost: ₹0 to start.** Resend's free plan gives 3,000 a month and 100 a day ([checked 25 December](docs/findings/ai-native-audit-and-rivals.md)). A deal with two tenants takes about 13 emails, so that is about 230 deals a month.
- **It changes a decision:** no emails until Aman says yes ([24 December](docs/decisions.md)).

## Registration and police verification inside the product

**Today:** a partner broker does both, with every field coming from the app. That is the right start.

| Stage | Registration | Police | Move on when |
| --- | --- | --- | --- |
| **Now:** the broker does it | Add witnesses, the visit time, the broker's fee and a status that everybody sees | The broker adds the proof (action 8) | Actions 1, 7 and 8 are done |
| **Next:** we run it | One service partner under contract for all deals, one price shown before the owner chooses, government fees at cost | Rules for each state kept as data: form, deadline, who files | About 20 registrations a month* |
| **Later:** built in | Ask the state for a direct link. NIC Pune built its system | Filed from the app where the police offer a way | The state agrees in writing |

*A starting value I chose, not a measured one.

What limits this today:

- **I found no public link (API) to the state's registration system.** The [state's page](https://igrmaharashtra.gov.in/Home/eregistration_about) mentions none.
- **Nobody can register for others as an official provider.** Maharashtra cancelled them in [September 2025](https://www.freepressjournal.in/mumbai/maharashtra-cancels-authorised-service-providers-for-leave-license-registration). Helpers still work, but each person proves their own identity with Aadhaar. We should never automate that step.
- **Maharashtra police:** news from [June 2025](https://www.mypunepulse.com/pune-among-first-to-adopt-maharashtras-new-digital-tenant-verification-system/) says that online registration passes tenant details to the police by itself. Filing services still tell owners to send a form. Ask one police station before we promise anything.
- **Goa police:** the owner files Form I within five days of the tenant moving in ([The Goan, April 2026](https://www.thegoan.net/goa-news/state-govt-notifies-new-tenant-verification-rules/146710.html)).
- **The owner carries the risk.** Not registering can mean up to 3 months in prison, a ₹5,000 fine, or both. Without a registered agreement, the tenant's word on the terms prevails ([section 55](https://www.advocatekhoj.com/library/bareacts/maharashtrarentcontrol/55.php)).
- **The law may move.** The central Registration Bill 2025 was still a draft in [August 2026](https://legiscore.in/news/registration-bill-2025-what-changes-for-how-documents-get-registered-e1c732).

## Not needed now

- **Holding rent or deposits:** needs a licence, see above.
- **Chat in the app:** the phone number is shared at the right moment already.
- **Credit scores or paid background checks:** more personal data to protect, before there is any demand.
- **More states:** first finish Maharashtra, then Goa.

## Decisions for Aman

1. **May the app email the people in a deal when it is their turn?** I recommend yes. Of the eight actions it removes the most waiting.
2. **After that, build the deposit account and the exit (2 and 3) before anything new for search?** I recommend yes. The big portals already do search.
3. **May a partner broker come back after registration, only to add the police report?** I recommend yes, without the PAN sheet and until that one paper is in.
4. **Who are the first partner brokers, and what do they charge?** An owner cannot hand an agreement over until one is named.

## What was checked, and what was not

- **Tried:** one full deal on a local copy with an owner, two tenants, a partner broker and an admin; then about 25 attempts at what comes after. Phone-size screens of the main pages. The live site's open pages and `/api/health`.
- **Not tried:** agreements on the live site (they were off until the end of this audit), sign-in with a real Google account, the state's registration form, a real police filing.
- **Weak sources:** the witness and Aadhaar details come from filing services, not from the state. The tax points come from a blog, except section 188.
- **Not legal or tax advice.** A Maharashtra property lawyer should confirm the refund and deduction rules before they go into the product.
