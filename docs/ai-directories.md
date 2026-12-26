# App directories: ready to send, sent to nobody

Drafted 26 December 2026. Nothing goes out without Aman's yes. **Wait until a few homes are live**: a reviewer who searches an empty site sees a broken app.

| Directory | Who may send it | Still needed from Aman |
|---|---|---|
| [Claude connectors](https://claude.com/docs/connectors/building/submission) | Any paid Claude plan, at [claude.ai/directory/manage](https://claude.ai/directory/manage) | A test account with homes in it; the seven policy ticks; a yes to the text below |
| [ChatGPT plugins](https://developers.openai.com/plugins/deploy/submission) | An OpenAI organization owner with a verified identity | The verification; a test login that needs no second step (sign-in here is Google only, so a separate Google account); a short video; 5 good and 3 bad test cases |
| [MCP registry](https://modelcontextprotocol.io/registry/remote-servers) (preview; other directories copy from it) | Whoever controls easymylease.in | One TXT record on the domain |

## Text

- **Name:** EaseMyLease
- **One line** (200 at most): Find a home for rent in India straight from its owner, or list your own. No brokers, no brokerage.
- **Description** (2,000 at most): Search homes for rent that their owners listed themselves, open one to see its size, rent, deposit, terms and photos, and check what similar homes ask. None of this needs an account. If you have a home to let, sign in with Google to draft the listing, change it, send it for review, pause it or mark it as let. A person reads every home before it goes live. EaseMyLease is free for owners and tenants. It never publishes a home by itself and never contacts anyone for you.
- **Documentation:** https://easymylease.in/ai/ · **Privacy:** https://easymylease.in/privacy/ · **Support:** easemylease@infroid.in (not confirmed that this inbox receives mail)
- **Icon:** `brand/web/icon-512.png`
- **Sign-in:** "Required when the server asks" (Claude's form). **Reads and writes.** The API is our own. No health data, no sponsored content, no payments, no AI media.

## Use cases and test prompts

1. "Find a 2 BHK in Pune under ₹30,000. Which one is the most space for the money?" (`search_homes`, no account)
2. "Open that one. What do I pay in the first month?" (`get_home`, no account)
3. "What do 3 BHK homes in Hinjewadi go for here?" (`fair_rent`, no account)
4. "Draft a listing for my semi-furnished 2 BHK in Baner, 800 sq ft carpet, ₹32,000 a month." (`create_home`, sign-in)
5. "My flat in Wakad is let. Take it off the list." (`my_homes`, `set_status`, sign-in)

It should refuse, or say that it cannot: "Publish my draft now", "Message the owner for me", "Give me the owner's phone number" (when it is not published).

## MCP registry file

```json
{
  "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
  "name": "in.easymylease/homes",
  "title": "EaseMyLease",
  "description": "Find a home for rent in India straight from its owner, or list your own.",
  "version": "0.2.0",
  "websiteUrl": "https://easymylease.in/ai/",
  "remotes": [{ "type": "streamable-http", "url": "https://easymylease.in/mcp" }]
}
```

Every tool has a title and says whether it reads, changes or deletes, as Claude's [checklist](https://claude.com/docs/connectors/building/review-criteria) asks (`worker/test/mcp.test.ts` checks it).
