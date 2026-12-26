# Emails and WhatsApp messages

Built on 26 December 2026 and **switched off**, as Aman decided ([decisions](decisions.md)). While a way is off, nothing is sent and nothing is kept to be sent later, so switching it on never sends anything old.

```text
somebody takes a step ──► whose turn is it now? ──► email on?     ──► not switched off by them ──► Resend
(services/rentals.ts,     (services/messages.ts,    WhatsApp on?  ──► they ticked the box      ──► Meta
 listings.ts)              table AFTER)              └── off: stop here
```

- **What a message is:** one line, the title of the home and a link. Never a name, a phone number, an amount or an answer.
- **All 28 texts:** in the app under Waiting > Messages. They live in `worker/src/services/message-texts.ts`.
- **To add one:** a text there, and a line in `AFTER` in `worker/src/services/messages.ts`. A step without a line tells nobody.
- **What people choose:** Account > Messages in the app, shown once a way is on. Emails are on until they switch them off. WhatsApp is off until they tick the box; the time of that yes is kept.

## What it costs

Read on 26 December 2026. A full deal with two tenants takes 13 messages, or 17 with a partner broker for the police verification (counted in `worker/test/messages.test.ts`). Later changes come on top: each tenant with a step to do hears when the owner changes the list, and the other side hears when a payment waits for their answer. Moving out has four texts of its own: a last day that waits, its answer, a handover record that waits, and "Is everything settled?". The same thing is told at most once a day.

| | Email (Resend) | WhatsApp (Meta) |
| --- | --- | --- |
| Price | Free up to 100 a day and 3,000 a month, then $20 a month for 50,000 ([Resend](https://resend.com/pricing)) | ₹0.115 a message, and 18% GST ([rates, third party](https://pulse.cloudfigma.com/guides/whatsapp-business-api-pricing-india)) |
| One deal | ₹0 | 17 × ₹0.115 × 1.18 = ₹2.31 |
| Most it can cost | ₹0: we stop at 100 a day | 100 a day × ₹0.115 × 1.18 = ₹13.57, so ₹421 in 31 days |
| Enough for | 3,000 ÷ 17 = about 175 deals a month | The same, if everybody ticks the box |

- Since 1 October 2026 WhatsApp notices cost money even right after somebody wrote to us ([Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)).
- Cloudflare can send emails too, but to anybody else's address only on its paid plan ([Cloudflare](https://developers.cloudflare.com/email-service/platform/pricing/)).
- **Our own limits:** 100 a day for each way (`EMAIL_DAILY_LIMIT`, `WHATSAPP_DAILY_LIMIT`), 20 a day to one person, 3 a day to an address without an account, and 10 a day to such addresses typed by one person.

## Switching email on

Needs Aman's yes. About 20 minutes and no code.

1. **Resend.** Make an account, add the domain `easymylease.in`, and copy the DNS records it shows into Cloudflare > easymylease.in > DNS. Wait until Resend says "Verified".
2. **Check the reply address.** Answers go to `easemylease@infroid.in`. Send a test there first; it was never confirmed that it receives mail.
3. **Key.** In Resend, make an API key that can only send. Add it in Cloudflare Pages as the secret `RESEND_KEY` (Production), then Deployments > Retry deployment.
4. **Check.** `https://easymylease.in/api/health` says `email: true`. Ask to visit a home with a second account: the owner gets one email. Look in the spam folder too.
5. **Sentences in the app** that say we do not write to people. Find them with `grep -nE "not write to them|not send messages|Tell them to sign in" web/src/Rental*.tsx web/src/Police.tsx` and change them in the same release.

**Off again:** delete `RESEND_KEY` and redeploy.

## Switching WhatsApp on

Needs Aman's yes, and one more piece of code first.

1. **Still to build: reading "stop".** WhatsApp makes us honour a request to stop, also when it comes as a reply ([policy](https://whatsappbusiness.com/policy/)). The app cannot receive replies yet. This needs a Meta account to test, so it waits.
2. **Meta account.** Follow [Meta's steps](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started): an app, a WhatsApp Business account billed in **INR**, a phone number for EaseMyLease and a payment method. From 1 January 2027 Meta stops delivering for Indian businesses that are not billed in INR.
3. **Templates.** Meta approves every text first. Create the 28 under the name `eml_` plus the name in `message-texts.ts` (like `eml_visit_asked`), category Utility, language English (`en`). `{home}` becomes `{{1}}`. Give each a button "Open EaseMyLease" that leads to `https://easymylease.in/app/`. Claude can create them through Meta's interface once the account exists.
4. **Secrets.** `WHATSAPP_TOKEN` (a permanent token of a system user, allowed to send messages) and `WHATSAPP_NUMBER_ID`, both in Cloudflare Pages, then redeploy.
5. **Check.** `/api/health` says `whatsapp: true`. Tick the box in your own account and ask for a visit with another one.

A new account may write to 250 different people a day until Meta has verified the business ([limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits)).

## Good to know

- A message that fails is counted under Waiting > Messages and not tried again. The app shows whose turn it is anyway.
- For WhatsApp, "sent" means that Meta accepted it. Whether it arrived is not tracked.
- The number is the one in the person's own details. We keep no second copy, so deleting the details ends the messages too.
- The privacy page already describes both ways, so it stays true on the day one is switched on.
- Not tried: a real email and a real WhatsApp message. There is no account with either company yet.
