# MCP server

URL: `https://easymylease.in/mcp` (streamable HTTP, stateless). Sign-in is OAuth 2.1 with PKCE: the AI app opens `/authorize`, you sign in with Google, see who is asking and what it may do, and press Allow. Clients that support dynamic registration or Client ID Metadata Documents connect without any setup on our side.

**An assistant acts as you, with your permissions, and no more.** The web app and every tool call the same services (`worker/src/services/`), which call one set of checks (`worker/src/permissions.ts`).

## Never possible through MCP
- Publishing or approving a listing. Approval is web-only and needs a signed-in admin (`assertHumanAdmin`), and is bound to the exact revision the admin was looking at: if the owner changes anything meanwhile, approval is refused. There is no such tool, and the service refuses an MCP-origin actor even if one were added.
- Anything else an admin does: reading all homes or people, taking a home down, blocking, naming admins, the history. An assistant connected by an admin gets none of it, only `usage_report`.
- Posting to a portal, sending a message, or contacting a tenant. No such tool exists.
- Anything about rent agreements: requests for a home, ID details, drafts and papers. There is no tool, and `partIn` and `assertInPerson` refuse an MCP-origin actor.
- Reading another owner's drafts or private fields (owner phone, flat number, notes).

## Scopes
- `mcp:read`: search, get, my listings, check, suggest rent (and `usage_report` for admins).
- `mcp:write`: also draft, update, add/delete photos, submit for review, set availability, confirm, archive.

The server asks for both, and the approval page lets you untick `mcp:write`. Claude requests exactly what the server names ([Claude docs](https://claude.com/docs/connectors/building/authentication)), so naming only read would hide every editing tool.

## Tools
| Tool | Scope | What it does |
|---|---|---|
| `search_listings` | read | Live listings, public fields only. Sorts by newest, lowest monthly cost, largest carpet area or most space for the money |
| `get_listing` | read | By slug or id. Own listings include private fields and missing-field list |
| `my_listings` | read | Status, review note, missing fields, "30-day confirm due" flag |
| `check_listing` | read | What is still missing before submit (a pin code counts) |
| `suggest_rent` | read | Range from EML listings (live and rented) in the same city and BHK; says how many comparables; no market scraping |
| `usage_report` | read, admin | Free-tier use, account-wide |
| `create_listing_draft` | write | Private draft |
| `update_listing` | write | On an approved listing, rent, deposit, negotiable and available-from are instant. Any other edit waits for an admin beside the live version, which stays as it is |
| `add_photo` / `delete_photo` | write | Base64 or https URL; 2 MB max; JPEG, PNG or WebP; 25 per listing. On an approved listing the change waits like an edit |
| `submit_listing_for_review` | write | Fails with the missing fields if incomplete. Also sends an edit again that came back with a note |
| `set_availability` | write | Pause, mark rented, re-open a previously approved listing |
| `confirm_still_available` | write | Answers the 30-day check |
| `archive_listing` | write | Removes it from view |

Not built yet (phase 2 in the plan): `list_enquiries`, `update_rent_status` (rent-out tracker). Tenants ask for a home on the web (docs/findings/rent-agreements.md), by phone (if the owner chose to publish it) or through the portal links.

## Audit
Every change writes a row to `audit` with the actor and `via` (`web` or `mcp`).
