# EaseMyLease design system

"Line-drawn": count it at a glance. Every home is drawn to the same scale, so two homes can be compared by looking. Picked by Aman on 25 December 2026.

- **One tile is 50 sq ft. One coin is ₹2,500 a month.** The numbers live in [draw.ts](draw.ts) and nowhere else.
- **A door is an owner's home**: open (live), ajar (with the reviewer), shut with a sign (paused), shut with a plant (rented), dashed (draft), off its hinges (sent back).
- **A page is an agreement**: a line for each step or person, with a signature on the ones that are done.

| File | What it is | Used by |
| --- | --- | --- |
| [eml.css](eml.css) | Tokens, components, page patterns. Evening colours follow the device. | Everything |
| [draw.ts](draw.ts) | Every drawing, as SVG strings: tiles, coins, doors, tower, keys, floor plan, agreement | Everything |
| [icons.ts](icons.ts) | One icon set, drawn on a 24 px grid | Everything |
| [html.ts](html.ts) | Page parts as HTML strings: header, search, home card, gallery, facts, terms | `site/build.mjs`, `worker/src/views.ts`, `worker/src/oauth-ui.ts` |
| [text.ts](text.ts) | The same home as plain text and as JSON-LD, and `/llms.txt`: for AI apps and search engines | `site/build.mjs`, `worker/src/views.ts` |
| [page.ts](page.ts) | Small browser script: rent slider, photo viewer, videos, saved homes, live homes | Public pages |
| [map.ts](map.ts) | The map in search: rent tags, tags that share, list and map lighting each other up | `/browse`, loaded only when the map is opened |
| [gmaps.ts](gmaps.ts) | Loads Google Maps and gives it our colours | `map.ts`, the owner's pin in `web/src/PinMap.tsx` |
| [../web/src/ui.tsx](../web/src/ui.tsx) | The same parts as Preact components | Owner app |

`scripts/design.mjs` bundles the CSS and the script to `/eml.css` and `/eml.js`.

## Drawing

- Solid shapes with round corners, seen from the same height: 2 across for 1 down. Line 1.5 px, no fills, no shadows, no words inside.
- One full outline, one faint crease, one bright line (`hi`) for the part that matters: the last coin, the flat's floor, the door leaf.
- A drawing always says something true about the page: a count, a state or a step. No decoration.
- The words beside it carry the same fact, so the drawing is hidden from screen readers.
- `SPRITE` goes once on every page; tiles and coins point at it.
- Things move only when touched, on one spring (stiffness 100, damping 18). Nothing moves with "reduce motion" on.

## Rules

- Use the tokens (`--ink`, `--deep`, `--soft`, `--line`, `--wash`, `--s1` to `--s9`, `--r`). No new colours, sizes or shadows in a page.
- Things that belong together share one ruled box (`.eml-cells`). No floating cards.
- One filled button per view. Everything else is an outline.
- Say what happens next in plain words. No exclamation marks, no jargon, sentence case.
- Never show colour or a drawing alone: every state has a word.
- Tap targets at least 44 px. Every page works at 320 px, by keyboard, and in the evening colours.
- Tenant pages: ask to visit or rent in the app, call the owner or open the portal listing. No WhatsApp.
- Public pages work without JavaScript; the script only adds comfort.

The method behind the drawings is [hairline](https://github.com/lucasmarkes/hairline) (its `hairline-create` skill); all code and artwork here is our own.
