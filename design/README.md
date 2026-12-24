# EaseMyLease design system

"Soft and airy": light canvas, one deep sage for action, big photos, few words. Picked by Aman on 25 December 2026.

[Design system with live components](https://claude.ai/artifact/RVkhbvW14j4LMp8WmwZtX1) · [Clickable screens](https://claude.ai/artifact/UcRBCQj2CzrKLHBq4ZUozP) (both private to Aman)

| File | What it is | Used by |
| --- | --- | --- |
| [eml.css](eml.css) | Tokens, components, page patterns. Evening colours follow the device. | Everything |
| [icons.ts](icons.ts) | One icon set, drawn on a 24 px grid | Everything |
| [html.ts](html.ts) | Page parts as HTML strings: header, search, home card, gallery, rent panel, facts | `site/build.mjs`, `worker/src/views.ts`, `worker/src/oauth-ui.ts` |
| [page.ts](page.ts) | Small browser script: photo viewer, videos, saved homes, live homes, search form | Public pages |
| [../web/src/ui.tsx](../web/src/ui.tsx) | The same parts as Preact components | Owner app |

`scripts/design.mjs` bundles the CSS and the script to `/eml.css` and `/eml.js`.

## Rules

- Use the tokens (`--sage`, `--space-5`, `--radius-lg`). No new colours, sizes or shadows in a page.
- One primary button per view. Everything else is quiet.
- Say what happens next in plain words. No exclamation marks, no jargon, sentence case.
- Never show colour alone: every state has a word and an icon.
- Tap targets at least 44 px. Every page works at 390 px, by keyboard, and in the evening colours.
- Tenant pages: call the owner or open the portal listing. No WhatsApp.
- Public pages work without JavaScript; the script only adds comfort.
