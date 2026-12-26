# Moving out

Built 26 December 2026 (action 2 of the [audit](../../AUDIT.md)). Aman asked for a product that covers the whole stay, "even till exit from that property". He said yes to the exit; how it works below is Claude's choice, for his review. No lawyer has read it.

## The flow

It is one page in the agreement, for both sides. While somebody leaves, the page puts the four parts first, in this order:

```text
1 THE LAST DAY          2 THE HOME               3 THE DEPOSIT             4 THE END
one side names it ──►   one record of the   ──►  the owner lists what ──►  both say that
the other says          last day, next to        they keep back; the       nothing is open.
yes or no               the first day            tenants answer each       It stays readable
                                                 line; the rest goes
                                                 back at once
```

| Part | Who | What happens |
| --- | --- | --- |
| Last day | Either side | Names a day, with a reason if they like. The app says next to it what the agreement asks for: notice, lock-in, end. The other side says yes, or no with a reason. A no can still become a yes. A day that both agreed on stays until a newer one gets a yes |
| Letter | Who named it | A filled-in notice to send from their own mail app, because an agreement asks for one in writing. We never send it |
| Steps | Owner and tenants | The home's own list for moving out, with due days counted from the last day ([steps](move-in-steps.md#moving-out)) |
| First day | Either side | Keys, meters, words about the condition and photos. Best on the day of moving in, and possible until the end |
| Handing back | Either side | The same for the last day, shown next to the first. Each side writes its own words and cannot change the other's. Every change asks the other side again. After a yes the record is fixed, photos too |
| Kept back | Owner | One line for each thing: damage, unpaid bills, unpaid rent or something else, with a reason and up to 3 bills or photos |
| Answer | Tenants | Yes, or no with a reason. The owner strikes the line out or keeps it, and then both can read that they do not agree |
| Refund | Either side | Amount, day, way and transaction ID. It counts as returned once the tenants say so, or wrote it themselves |
| End | Both | Each says that nothing is open. One is enough when both agreed on the handover and on every line, and nothing is left to return |

Two things follow from a last day that both agreed on. The owner can put the home back on the site, free from the day after. And a home whose tenants have no last day can no longer be shown as free.

## The sum

```text
deposit paid − kept back and agreed − returned = left
left − kept back and not agreed − returned and not confirmed = to return now
```

Example: ₹90,000 paid, ₹4,500 for a wall agreed, ₹500 for a lost card not agreed. ₹85,000 is to return now, and ₹500 stays open between them.

The day it is due comes from the agreement: the days after the home was handed back. If the agreement names interest for late money, the page counts it. The app never decides who is right and holds no money.

## Who sees what

| | Last days, handover, photos, bills, deductions |
| --- | --- |
| Owner, and tenants who said yes | read all of it, also after the end |
| Partner brokers, admins, AI apps | nothing |

The reasons, records, photos, bills and amounts are encrypted like the agreement. The last days themselves are stored as plain dates. The owner's phone number is hidden from the tenants after the end, or 90 days after the last day. Whoever was asked to do a police verification and has not begun is let go at the end.

## What the rules are based on

Read 26 December 2026.

| Rule in the app | Why |
| --- | --- |
| The refund day comes from the agreement. We name no legal deadline for Maharashtra | None was found for a leave and licence agreement ([Business Today, 5 August 2026](https://www.businesstoday.in/amp/personal-finance/real-estate/story/security-deposit-on-rental-homes-what-landlords-can-and-cannot-deduct-from-your-rent-deposit-547191-2026-08-05)) |
| Tamil Nadu and Uttar Pradesh: due on the day the home is handed back | [Tamil Nadu Act 42 of 2017](https://www.indiacode.nic.in/bitstream/123456789/21810/1/2017tn42.pdf), s. 11(2); [UP Act 16 of 2021](https://www.legitquest.com/act/uttar-pradesh-regulation-of-urban-premises-tenancy-act-2021/BBF7), s. 11(2) |
| Each deduction has its own reason and bill, and "normal wear is not damage" stands next to the form | A loss has to be proved. The Bombay High Court let an owner claim damages after taking the home back, and gave the tenant the deposit with 15% interest because the loss was not proved ([Live Law, December 2026](https://www.livelawbiz.com/arbitration/accepting-possession-does-not-end-landlords-right-to-claim-damages-bombay-high-court-561100)). Normal wear is left out in both Acts above, s. 15(1) |
| What nobody argues about goes back at once | Follows from the two rules above. It is our advice, not a quoted law |
| The app writes down both sides and does not judge | In Maharashtra the Competent Authority looks only at the agreement, and claims about money go to a civil court ([Bombay High Court, 5 May 2026](https://www.livelaw.in/pdf_upload/2026/05/07/mohammed-arbaaz-aziz-farooqui-v-hiroo-hiranand-ragoowansi-672406.pdf)) |
| A warning at refunds of ₹20,000 or more in cash | [Section 188](https://www.incometaxindia.gov.in/w/section-188-79) of the Income-tax Act 2025. Whether a rent deposit counts is a question for a chartered accountant |
| In some states the owner can end it early only for the reasons in the law | The state table in [rent agreements](rent-agreements.md#what-each-state-changes) |

**Not verified:** whether a registered licence that ends early needs a registered cancellation deed; whether Goa's 2026 rules ask an owner to report that a tenant left (the Act itself does not, ss. 3 to 5). A lawyer should answer both.

## Limits

- One tenant speaks for all tenants, and the page shows who it was.
- A handover record that both agreed on, and a stay that has ended, cannot be opened again.
- If the other side never answers, the page keeps what was written, but the stay does not end unless everything was agreed before. After 60 days it stops asking.
- For an agreement added by hand the owner copies the notice, the lock-in and the refund days from the paper. The tenants see them.
- Photos are made smaller before they are sent, to at most 2 MB each, 12 from each side for each of the two days. At worst that is 48 × 2 MB = 96 MB for one stay, so the free 1 GB of storage holds about 10 such stays. Watch it before many people use this.
- Not built: renewal, a UPI link with the amount filled in, and reminders before the last day. The messages for a named day, an answer, a record and the end exist, and are switched off like all others ([messages](../messages.md)).
- Not tried: a real move-out.

Code: `worker/src/services/exit.ts` (steps), `leave.ts` (the rules as pure functions), `proofs.ts` (photos and bills), `deposit.ts` (lines), `web/src/Leaving.tsx`, `Handover.tsx`, `Money.tsx`, `migrations/0011_exit.sql`; tests in `worker/test/exit.test.ts` and `leave.test.ts`.
