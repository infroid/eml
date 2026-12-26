# Audit of the app, and what rivals do

Checked 25 December 2026 for the [AI-native plan](../ai-native-plan.md). "Verified" = read in the code, tried on the live site, or read on the page linked. The rest says what it is.

## Audit (verified)

This is the app as it was on 25 December. Step 1 of the plan (PR #34, live 26 December) dealt with 4 and 5, the invite in 1, and the silent pause in 3.

Live site: `/api/public/listings` returned 0 homes; `/api/health` ready, `tickSecret: false`, `usageCheck: false`; `/llms.txt` 404; `POST /mcp` without sign-in 401.

1. Nothing to find. Listing needs `can_list` from Aman, then a hand review: two gates.
2. A tenant can call an owner or open a rival portal when the listing has a phone number or link, and nothing else. An account gives a tenant nothing to do. No request is stored anywhere, so brokers and points have nothing to work on.
3. "Every 30 days we ask the owner" is on the home page, but `TICK_SECRET` is not set and `services/tick.ts` tells no owner. Switched on as it is, it would pause homes nobody confirmed for 37 days without a word to their owners.
4. Admin gaps: `users.disabled` is read but nothing sets it; no list of all homes, take-down, second admin or history view. Changes to who may list and added photos are not in the audit table.
5. Any edit beyond rent, deposit, "negotiable" and the available date takes a live home offline.
6. AI: search needs sign-in, app listing pages have no JSON-LD, and 2 of 14 tools repeat others (`confirm_still_available`, `check_listing`).
7. No map position in the app; pin code optional and not a column.
8. "No brokers, no brokerage" stands in about ten places: `site.config`, `site/build.mjs`, `worker/src/views.ts`, `web/src/ui.tsx`, `web/src/main.tsx`, `design/html.ts`.
9. Also seen: homes live in two places (`properties/` and D1); `suggest_rent` knows only our own data; no report button and no way to delete an account.

## Rivals

| Site | Finding | Source |
| --- | --- | --- |
| Housing.com | Search, refine and compare in ChatGPT, 11 Jun 2026 | [afaqs](https://www.afaqs.com/news/digital/housingcom-brings-property-search-to-chatgpt-12027338) |
| Square Yards | ChatGPT app, 10 Jun 2026; buying only, contact on its own site | [company blog](https://www.squareyards.com/blog/square-yards-chatgpt-property-search) |
| NoBroker | Tenants: 9 owner contacts free, then ₹1,649 + GST for 25 in 3 months, ₹3,999 for 50 in 45 days, ₹5,999. Another, promotional, article gives ₹999, ₹2,999 and ₹5,499 | [NoBroker forum](https://www.nobroker.in/forum/what-is-the-difference-between-the-nobroker-tenant-plans/) |
| NoBrokerHood | NoBroker's app for running housing societies, not a rental site. The rental rival is NoBroker | [Wikipedia](https://en.wikipedia.org/wiki/NoBroker) |
| MagicBricks | Up to 5 contacts free, then paid. Partner Content, a weak source | [medianews4u](https://www.medianews4u.com/nobroker-vs-99acres-vs-magicbricks-comparing-search-experience-owner-access-and-property-services/) |
| 99acres | Sells listing packs to owners and agents. No use through a person's own AI found, same for NoBroker and MagicBricks (web search, 25 Dec 2026) | same article |
| Portals in general | "View contact" reportedly sends the number to 5 to 10 brokers, about 6 calls in an hour. One newsletter, not confirmed elsewhere | [Your number was purchased](https://unionpress.beehiiv.com/p/your-number-was-purchased) |
| Zillow | Scores agents on answer rate over the past 3 months, show rate and rating | [Zillow](https://www.zillow.com/agents/understanding-your-best-of-zillow-score) |

So search through AI is no longer special. Listing, asking and answering through one's own AI, with no paywall on the owner, still is.

## Costs and limits

- Google Maps, India: 70,000 dynamic map loads a month free, then $2.10 per 1,000; the embedded map is free ([prices](https://developers.google.com/maps/billing-and-pricing/pricing-india)). They apply only to accounts billed in India with a large majority of use in India ([conditions](https://developers.google.com/maps/billing-and-pricing/india)); the general allowance is 10,000. A daily quota stops requests; a budget only warns ([costs](https://developers.google.com/maps/billing-and-pricing/manage-costs)). Looked-up positions may be kept 30 days ([terms](https://cloud.google.com/maps-platform/terms/maps-service-terms)). Billing must be on.
- Email: Cloudflare's free plan sends only to verified addresses. Resend is free for 100 a day and 3,000 a month ([prices](https://resend.com/pricing)).
- Claude: own addresses on every plan, one on the free plan ([help](https://support.claude.com/en/articles/11175166)). ChatGPT: writing through an own address is reported for Business and Enterprise only (secondary source, not tested), so its directory matters.

## Law (not advice)

- Real Estate Act 2016, section 2(zm): an agent acts in a transfer "by way of sale" ([text](https://future.indiankanoon.org/doc/110329083)). The ministry's FAQ 18 says portals engaged in selling are covered, and says nothing on rentals ([FAQ](https://mohua.gov.in/upload/uploadfiles/files/FAQs-on-RERA%281%29.pdf)). Ask a lawyer.
- Data protection: main duties reported from May 2027 ([Taxmann](https://www.taxmann.com/post/blog/analysis-indias-dpdp-act-and-rules/)).
- Pin codes used in the plan: 411057 from our own listing; 411045 and 411033 from public pin code lists.
