# Steps for moving in and out

Built 26 December 2026. Aman asked for it: after the agreement is registered, each home can have its own steps, set in the app or through the owner's own AI, so that both sides know what to do. His two examples were the society's app for the tenants and the owner's email to the society office.

## The flow

```
The home's list ───────── copied when registered ──────► The agreement's list ◄──── ticks
owner, by hand or through their AI                       owner changes it, web only    each person, their own steps
```

| Step | Who | What happens |
| --- | --- | --- |
| Write | Owner | My homes > Steps for moving in and out. Five suggestions to start from, or any step of their own, up to 30 for both lists together. Each says who does it, by when (days from the first day), how, and holds a link if there is one |
| Or ask an AI | Owner's AI | `set_move_in_steps` ([mcp](../mcp.md)) writes the same list, for the home only |
| Remind | App | While the agreement is being registered, the owner sees how many steps come next, or that there are none yet |
| Copy | App | When it is registered, the agreement takes its own copy. Later changes to the home's list do not touch it |
| Do | Owner and tenants | Both see the same list at the top of the agreement, with names and dates. Each person ticks their own steps, and can take back only their own tick |
| Change | Owner | "Change the steps" in the agreement. A step that stays keeps its ticks. It starts afresh if it goes to somebody else, or if its email changes. A second tab with an older list saves nothing |

A step belongs to the owner, to every tenant for themselves (done when all have done it), or to one tenant for all.

## Moving out

The same list holds the steps for leaving, marked `phase: "out"`. They appear once a last day is named, and their due day counts from that day (-7 is a week before). Until then the owner sees them only on the home's own page. Suggestions to start from: tell the society office, book a slot for the lift, pay the last bills, empty and clean the home, leave the society's app. What else happens at the end: [moving out](move-out.md).

## An email to the society

A step of the owner can be an email. The owner writes it once for the home, with words in braces, and each agreement fills them in: `{flat}`, `{building}`, `{tenants}`, `{first day}`, `{last day}`, `{months}`, `{registration number}`, `{registered on}`, `{owner}`. `{tenants}` on a line of its own becomes a numbered list. What the agreement does not know stays in square brackets and is named above the buttons.

**We never send it.** The owner opens it in their own mail app or copies the text. The list lives in `worker/src/mail-words.ts`; a word that is not in it is refused when the step is saved.

## Who sees what

| | Home's list | Agreement's steps and ticks | The filled-in email |
| --- | --- | --- | --- |
| Owner | reads and changes | reads and changes | reads |
| Owner's AI | reads and changes | no | no |
| Tenants who said yes | no | read, tick their own | only the address, what it says about them, and whether they get a copy |
| Partner broker, admins | no | no | no |

The home's list is meant to hold no tenant names: an email uses words in braces, and the form asks to leave names out. So it is stored as plain text. The agreement's copy is encrypted like its terms.

## Limits

- An agreement added after its first day gets no move-in steps by itself, because its tenants live there already. The owner can still add them. It does get the steps for moving out.
- If the site ever goes back to the build before this one, agreements registered meanwhile get no copy. The owner adds the steps with one button, which starts from the home's list.
- No reminders: people see what waits for them when they sign in.
- How a tenant registers in NoBrokerHood (install the app, pick the society and the flat, say whether you own or rent) comes from one user guide, not from NoBrokerHood's own pages, which do not say it. Who approves a new resident is not verified, so the suggested step does not promise it.
- Not built: steps for the partner broker, and police rules by state.

Code: `worker/src/services/move-in.ts`, `web/src/MoveIn.tsx`, `migrations/0005_move_in.sql`, tests in `worker/test/move-in.test.ts`.
