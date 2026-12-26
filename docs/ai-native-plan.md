# AI-native plan, final version

25 December 2026. Step 1 is live since 26 December ([status](status.md)). Steps 2 to 5 stay a proposal, and each needs its own yes ([decisions](decisions.md)). The same plan with drawings and screens: [visual plan](https://claude.ai/artifact/NhEuTLqj9bBqU4Z79JsnGa) (private). Evidence: [audit and rivals](findings/ai-native-audit-and-rivals.md).

A value marked * is a starting value chosen by Claude. Keep these as settings.

## The idea

```text
you, or your own AI
      │
      ▼
list or map ──► the owner answers ──► done, ₹0
                      │
                      └─ only if you ask ──► one broker, name and fee first
                                                   │
                                        no call in 4 hours* ──► you choose the next
```

## Roles: 3

A visitor needs no account. An AI is never a role: it acts as the person who connected it.

| Can do | Visitor | Member | Broker | Admin | Through their AI |
| --- | --- | --- | --- | --- | --- |
| Search in a list or on the map, open a home, check a fair rent | yes | yes | yes | yes | yes, without sign-in |
| Add and edit up to 10 homes with photos, send for review, pause, reopen, mark as let, remove | | yes | yes | yes | yes |
| Answer people who ask about your home | | yes | yes | yes | AI prepares, person taps |
| Ask an owner, ask for a broker, report a home | | yes | yes | yes | AI prepares, person taps |
| Delete your account | | yes | yes | yes | no |
| Work in up to 6 pin codes | | | yes | | no |
| Get requests one at a time, take or pass | | | yes | | yes |
| Bring a home by inviting its owner, send contributions, see points | | | yes | | yes |
| See what waits, with the checks done | | | | yes | read only |
| Approve or send back homes, approve or pause brokers, settle reports and contributions, see all homes and take one down, block a person, name an admin, read history and limits | | | | yes | no |

- Member: everyone with an account, tenant or owner, whichever they are today.
- Broker: a member the admin approved, with a stated fee, a phone number the admin has called, and a RERA number if there is one.
- Admin: Aman and people Aman names.

## AI tools: 17 (14 today)

- Anyone, without sign-in (3): `search_homes`, `get_home`, `fair_rent`.
- Member (10): `my_homes`, `create_home`, `update_home`, `remove_home`, `add_photo`, `remove_photo`, `send_for_review`, `set_status`, `prepare_request` (owner, broker or report), `my_requests`.
- Broker (3): `my_leads`, `answer_lead`, `add_contribution`.
- Admin (1): `waiting`, read only, public fields and check results.
- Never by AI: sending a request or sharing a phone number, approving anything, becoming a broker, deleting an account.
- To test first: one address that serves people with and without an account. If a client cannot do that, search gets its own address.

## Brokers, points and turns

- A broker never lists in their own name. They invite the owner, who confirms and owns the listing. That broker is first in line if someone asks for a broker for that home, and this does not use up a turn.
- One request goes to one broker. The person sees the name, pin codes, fee in rupees and points, and only then shares a number.
- The broker has 4 hours*, counted from 9 am to 9 pm, to call. After that the person may choose the next one. A missed call uses up the turn. After 3 misses in a row*, requests pause.
- Points*: bring a home that goes live 10, visit and check someone else's home 5, share a real rent from a signed agreement 3 (only size, area, month and rent are shown), report a home that is let or wrong 2. The owner or the admin confirms each one.
- A false claim loses its points. A second one closes the account.
- Points count only in the pin code where they were earned, and each one lives 3 months from the day it was earned: `SUM(points) WHERE earned_at > now − 3 months`. No clean-up job.
- Turn: weight = 5* + points in that pin code. The next request goes to the broker furthest behind their share. Checked example: 40, 15 and 0 points split the next 14 requests 9, 4 and 1.
- EaseMyLease takes ₹0 from brokers too, so brokers bring no income for now.

## List or map

- One switch on `/browse`. The list stays the default and works without JavaScript. The map loads only when someone presses Map.
- Tags show the rent, in the Line-drawn look. Homes close together share a tag. List and map highlight each other. Google's logo and terms stay visible.
- The owner drops the pin (Google allows a looked-up position to be kept only 30 days). It stands at the society gate; a house on its own shows a circle of about 300 m.
- Daily limit of 2,200 map loads (70,000 free a month ÷ 31 = 2,258), then the list only. This allowance needs a Google account billed in India with most of its use in India. Check it on the account first: the general allowance is 10,000 a month, which means 320 a day.

## Data

- Three new tables: `brokers`, `requests`, `points`. The 4 tables of today stay.
- `listings` gains `lat`, `lng`, `pincode`, and keeps the approved copy live while an edit waits.
- `users.role` becomes member, broker or admin. `can_list` goes.

## Five steps

Each step goes live only with Aman's yes. Brokers come last: until tenants can ask, there is nothing to give a broker.

| Step | What | Needs from Aman | Done when |
| --- | --- | --- | --- |
| 1 Three roles, clean base (large) | Open listing to every account; admin gets all homes, take down, block, name an admin, history; live homes stay live during an edit; daily check on, which first only reports overdue homes to the admin | `TICK_SECRET` in Cloudflare and in GitHub, `APP_URL` in GitHub | A new owner lists without an invite; any home can be taken down from one page |
| 2 The map (medium). Dropped on 26 Dec for cost reasons, see [decisions](decisions.md) | Pin and pin code on every home, list or map, one free map on each home's page | Google Cloud account billed in India, one map key | A phone user goes list, map, home without losing the search |
| 3 The AI front door (medium) | "Or ask your own AI" on the home page, search without sign-in, the 17 tools, `llms.txt`, JSON-LD and a text copy of each home, directory listings | Yes before anything is sent to a directory | Claude and ChatGPT each find a home and draft a listing on the live site |
| 4 Ask the owner (medium) | Requests, emails to owners (also the 30-day question; only then does the daily check pause homes nobody confirmed), number shared only by its owner, reports, delete account | Yes to sending emails, a mail service account | Half of questions answered within a day* |
| 5 Brokers, a small trial (large) | Broker pages, points, turns, "Ask for a broker", 5 to 10 invited brokers* in 411057, 411045 and 411033 for 3 months | A lawyer reads the terms; one call to each broker | 10 homes brought, half of requests called within 4 hours* |

### Step 1 in detail (built, PR #34)

1. Roles. A migration changes `users.role` to member, broker or admin (owner becomes member) and drops `can_list`; `ALLOWED_EMAILS` and the invite-only words go. Broker is only a value until step 5. The table has a CHECK, so it has to be rebuilt; the Worker applies migrations by itself on the live data, so test on a copy with rows in it.
2. Edits. An edit to an approved home waits beside the live version: text, details and photos. Visitors, search and AI see the approved version until Aman approves. Rent, deposit, negotiable and the available date still change at once. Sending an edit back leaves the live version alone.
3. All homes. The admin page lists every home with its state, and finds one by home or person. "Take down" needs a reason, works like a send-back (the owner reads it, fixes and sends again), and hides the page and its photos.
4. People. Block and unblock: sign-in and connected AI stop at once, and the person's live homes go offline. Name or remove an admin, never yourself or the last one. `ADMIN_EMAILS` stays as the way back in.
5. History. The admin page shows who did what, newest first. Role changes, blocks, take-downs and added photos are written too.
6. Daily check. It runs and shows overdue homes to the admin. It pauses nothing until owners get emails in step 4. Until then the home page may not promise that we ask every 30 days.
7. All of it is for a signed-in admin on the web. An AI connected as an admin gets none of it.

Not in step 1: map, brokers, new AI tools, emails, "No brokers" wording.

## Earlier decisions this would change

| Until now | With this plan | Step |
| --- | --- | --- |
| "No brokers, no brokerage" on every page | "The owner first. A broker only if you ask." | 5 |
| Only owners Aman switches on may list (23 Dec) | Every account lists, Aman still approves every home | 1 |
| Edits take a live home offline (23 Dec) | The approved version stays live | 1 |
| No enquiry form, no emails (24 Dec) | Tenants ask through the site, owners get an email | 4 |
| No payment card (22 Dec) | Google needs a card on file; the daily limit keeps the bill at ₹0 | 2 |

Unchanged: EaseMyLease charges owners and tenants ₹0 (a broker's own fee is separate, and shown before a number is shared), no WhatsApp on tenant pages, approval by hand on the web, Cloudflare's free plan.

Left out on purpose: a chat box of our own, alerts for saved searches, builder, manager and reviewer roles, paid plans, WebMCP (still a browser trial).

## Risks

- No homes, no visitors. The largest one. Step 1 opens the door; Aman still has to bring the first owners.
- Friends confirming friends for points. The trial stays small for this reason.
- One person reads every home. Name a second admin when the queue is older than a day*.

## For a lawyer

- Whether a rentals-only broker needs a RERA number, and whether a site that introduces brokers counts as an agent. The Act speaks of transfer by way of sale, so it is not clear. The ministry says portals that sell are covered and does not mention rent.
- Terms of use, a complaints contact, liability for what a broker does.
- Consent, notice and deletion under the data protection law, with main duties reported from May 2027.

## Versions

| | Version 1, word for word | Version 2 | Final |
| --- | --- | --- | --- |
| Roles | 5: tenant, owner, broker, reviewer, admin | 4: member, broker, reviewer, admin | 3: member, broker, admin |
| A broker's homes | In the broker's name | The broker invites the owner | Same, and first in line for that home |
| Who gets a request | Top 3 brokers at once | The one with the most points | One, by fair turn |
| Points run out | All on one day, every 3 months | Each after 3 months | Same, counted per pin code |
| Ways to earn | 8 | 5 | 4, all checkable |
| Map | Its own page | A switch on the homes page | Same, with a daily limit |
| AI tools | 23, the AI sends | 18, the person sends | 17, the person sends |
| Why it changed | Three brokers calling at once is the portals' worst habit | The winner took every request; a newcomer could never start | |
