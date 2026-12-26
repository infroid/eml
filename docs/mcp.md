# MCP server

URL: `https://easymylease.in/mcp` (streamable HTTP, stateless). How a person connects it: [/ai/](https://easymylease.in/ai/). Texts for the app directories: [ai-directories](ai-directories.md).

**One address, with and without an account.** Connecting, listing the tools and the three open tools need no sign-in. The first call to any other tool gets a `401`; the AI app then shows its sign-in, and tries the same call again (`worker/src/index.ts`). This is what Claude calls [lazy authentication](https://claude.com/docs/connectors/building/lazy-authentication). ChatGPT reads the same challenge from the answer's `_meta` and each tool's `securitySchemes` ([OpenAI docs](https://developers.openai.com/plugins/build/auth)). Checked 26 Dec 2026 with the official MCP client and Claude Code against a local copy; not yet with ChatGPT, nor with Claude's Connect card on the live site.

Sign-in is OAuth 2.1 with PKCE: the AI app opens `/authorize`, you sign in with Google, see who is asking and what it may do, and press Allow. Clients that support dynamic registration or Client ID Metadata Documents connect without any setup on our side.

**An assistant acts as you, with your permissions, and no more.** The web app and every tool call the same services (`worker/src/services/`), which call one set of checks (`worker/src/permissions.ts`).

## Never possible through MCP
- Publishing or approving a listing. Approval is web-only and needs a signed-in admin (`assertHumanAdmin`), and is bound to the exact revision the admin was looking at: if the owner changes anything meanwhile, approval is refused. There is no such tool, and the service refuses an MCP-origin actor even if one were added.
- Anything else an admin does: reading all homes or people, taking a home down, blocking, naming admins, the history. An admin can allow one thing more, by its own tick on the approval page and for each app: `waiting`, which reads the homes that wait for review as they would look on the site, with the checks, and without the owner or the contact. An app connected before that tick existed, or before the person became an admin, does not get it: connect it again.
- Posting to a portal, sending a message, or contacting a tenant. No such tool exists.
- Anything about rent agreements: requests for a home, ID details, drafts, papers, payments, last days, handover records, and the steps of an agreement that is registered. (The home's own list of steps is open to its owner's AI; it is not meant to name a tenant.) There is no tool, and `partIn` and `assertInPerson` refuse an MCP-origin actor.
- Reading another owner's drafts or private fields (owner phone, flat number, notes).

## Scopes
- `mcp:read`: `my_homes`, private fields of your own home in `get_home`, and `waiting` for an admin who ticked it.
- `mcp:write`: every tool that changes something.

The server asks for both, and the approval page lets you untick `mcp:write`. Claude requests exactly what the server names ([Claude docs](https://claude.com/docs/connectors/building/authentication)), so naming only read would hide every editing tool. If you unticked it and later ask for a change, the app gets a `403` that lets it ask you again.

## Tools: 13
| Tool | Needs | What it does |
|---|---|---|
| `search_homes` | nothing | Live homes, public fields only, 20 at a time, each with a link to its page. Sorts by newest, lowest monthly cost, largest carpet area, most space for the money, ready soonest or city and area from A to Z |
| `get_home` | nothing | One home by slug, id or page address. Your own, when signed in: any state, private fields, what is missing and the move-in steps |
| `fair_rent` | nothing | Range from homes on EML that were approved (live or let) in the same city and BHK; says how many; no market scraping |
| `my_homes` | read | State, review note, missing fields, "30-day confirm due" flag. Short: `get_home` has the rest |
| `waiting` | read, admin, own tick | The review queue, read only |
| `create_home` | write | Private draft |
| `update_home` | write | On an approved home, rent, deposit, negotiable and available-from are instant. Any other edit waits for an admin beside the live version, which stays as it is |
| `add_photo` / `remove_photo` | write | Base64 or https URL; 2 MB max; JPEG, PNG or WebP; 25 per home. On an approved home the change waits like an edit. Photos in a chat are better added by hand in the web app: an AI would have to write out the whole file |
| `send_for_review` | write | Fails with the missing fields if incomplete (a pin code counts). Also sends an edit again that came back with a note |
| `set_status` | write | Pause, mark rented, re-open a previously approved home. `still_free` answers the 30-day check on a live home, and is refused if the owner closed it meanwhile |
| `set_move_in_steps` | write | The whole list of what has to happen after an agreement on this home is registered, and when its tenants leave (`phase: "out"`; [steps](findings/move-in-steps.md)). Needs the revision that `get_home` gave, so it cannot overwrite what the owner changed meanwhile |
| `remove_home` | write | Removes it from view |

The [plan](https://github.com/infroid/eml/pull/33) has 17, without `set_move_in_steps`, which came later. Five of them wait for what they work on: `prepare_request` and `my_requests` (step 4, requests to owners), `my_leads`, `answer_lead` and `add_contribution` (step 5, brokers).

Names until step 3: `search_listings`, `get_listing`, `suggest_rent`, `my_listings` and `check_listing` (now one), `create_listing_draft`, `update_listing`, `delete_photo`, `submit_listing_for_review`, `set_availability` and `confirm_still_available` (now one), `archive_listing`. `usage_report` is gone; the free limits are on the admin page.

## Without MCP
- `/llms.txt`: what the site is, how to connect, and the 20 newest open homes ([llmstxt.org](https://llmstxt.org)).
- `/l/<slug>.md`: a text copy of each live home. The static property pages have `/<slug>/index.md`. Each page names its copy in `<link rel="alternate" type="text/markdown">`.
- JSON-LD (`RealEstateListing`) in every live home's page.

All three are made from the same data as the page ([design/text.ts](../design/text.ts)), so they never say more than it does.

## Audit
Every change writes a row to `audit` with the actor and `via` (`web` or `mcp`).
