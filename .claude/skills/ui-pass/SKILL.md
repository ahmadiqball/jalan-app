---
name: ui-pass
description: Design, restyle or audit Kelana screens the way the owner likes it — purpose first, samples before big changes, then build, capture at phone/tablet/desktop, review the shots against the checklist, test, commit. Use for any UI/UX change, visual audit, responsiveness or mobile pass, or "make this page feel like the app".
---

# UI pass for Kelana

This is Kelana's version of the general method in `~/.claude/skills/design-loop` (loop, lessons, templates). This file adds Kelana's look, its own capture scripts (which reuse the E2E fake backend) and its gotchas.

Kelana is a group trip planner (Nuxt 4, `app/` srcDir, UnoCSS, Reka UI, i18n id default + `/en`). Its look is a **travel scrapbook on maps**: cream paper, teal `#0E6E76`, terracotta buttons `#B8521F`, Bricolage display type, the real logo (`CoreLogo`, never swap it). Polaroids with tape, push pins, postcards, luggage tags, sticky notes, tickets with tear lines, receipts with zigzag edges, dashed route strings, pins dropping onto MapLibre maps.

## The loop

1. **Purpose first.** Before styling, write one line on what the page does for the person (Kurasi = find a place; Rute = a guidebook to copy; trip tools = edit quickly). Pick the scrapbook object that fits that job: a ticket for a plan, a receipt for money, a polaroid for a place, a sticky note for a tip or an empty state. Don't stamp one pattern everywhere.
2. **Big layout change? Show samples first.** Write 2–3 options as one static HTML file under `scratch/samples/`, screenshot it with `pnpm ui:shot`, send it to the owner and wait for a pick. Small fixes and audits don't need this.
3. **Build it.** Follow the rules below.
4. **Build and restart the server.** The tools hit a real build, not `pnpm dev`:
   ```
   pnpm build
   # stop the old server task, then in the background:
   set -a && . ./.env && set +a && PORT=3000 exec node .output/server/index.mjs
   until curl -s -o /dev/null localhost:3000; do sleep 1; done
   ```
5. **Capture and look.** Always read the contact sheet images yourself; numbers alone miss most problems.
   - `pnpm ui:tour <tag> 390 [names]` — signed-in phone, full page, fake backend (never touches Supabase). Then `820` (tablet) and `1280` (desktop).
   - `pnpm ui:scroll <path> <tag> 390 844 700` — screen-by-screen on a phone, for long public pages (landing, Kurasi, Rute).
   - `pnpm ui:hover [paths]` — flags hover states that change text hue or drop contrast.
   - `pnpm ui:slow <tag> 390` — what people see while data loads.
   - `pnpm ui:shot <path> <out.png> [w] [h]` with `TYPE=` / `SCROLL=` for one state.
   - Output lands in `scratch/ui/<tag>/sheet.png` (gitignored).
6. **Review against the checklist.** Fix, rebuild, recapture until it's clean.
7. **Test and commit.** `pnpm typecheck`, `pnpm test`, `pnpm test:e2e` (needs the build on :3000). One commit per coherent change, message says what changed for the person. Never push or deploy unless the owner says "deploy" (that means fast-forward `main` and push; Vercel deploys `main`).

## Checklist (look for every one on every screen)

- **Phone (390, also 320):** no sideways overflow; nothing hidden under the top bar; the main action is on the first screen; cards aren't taller than they need to be (photos ~96–140px, rows 64–90px); long lists or card rows become swipe rows with `scroll-snap` and a peeking next card; maps 220–360px tall, not half the screen.
- **Text:** body 14–16px, labels ≥ 11.5px, nothing under 12px except tiny badges; display headings scale down on phones (≈26–34px).
- **Tablet (820):** no three columns squeezed into 820px; nav fits on one line (menu button below 1024px on the landing).
- **Hover and focus:** a hover never changes text colour on a filled button or link-styled-as-button; links in body text underline; icon buttons may tint. Every interactive thing has a visible focus ring. Nothing looks clickable that isn't (no fake inputs).
- **Surfaces:** fields and editing sit on white, not cream. Trip sections are folders (`layout-tab-bar.vue`): white paper inside a rim in the section colour.
- **Empty, loading, error:** each has a themed state (sticky note, skeleton in the shape of the real thing), never a bare grey box or blank map.
- **Motion:** `v-pop` drop-ins and `.pin-drop` pins respect `prefers-reduced-motion`; on phones, shorten scroll-pinned sections rather than drop them.
- **Words:** all copy through i18n in both `id.json` and `en.json` (add keys with a node script that keeps formatting); plural format `zero | one | many`.

## Gotchas that cost time before

- The global `.pop` class (scrapbook.css: `opacity:0` until `.is-in`) hides any element you name `pop`. Pick another class name.
- `v-pop` cards only appear after they scroll into view, so full-page and fast captures show them missing. That's the capture, not a bug; confirm with `ui:scroll` or a slower wait.
- UnoCSS only generates classes it finds in scanned files. `.ts` files in `app/utils`, `app/composables` and `shared` are scanned (see `uno.config.ts`); anywhere else, a class built at runtime won't exist.
- Classes on a component root can lose to the component's own `flex`; wrap it (`<span class="hidden sm:block"><X/></span>`).
- Base link hover applies only to `a:not([class])`; styled links set their own hover.
- `:where(.app-sky ~ *) { position: relative }` keeps the sky header from painting over the next section; keep `app-sky` on the page header.
- Maps: `MapsCanvas` (MapLibre + OpenFreeMap, variants `teal` / `paper`). Pins are slot content. Coordinates come from `server/data/geo-overlay.json`; never write coordinates to the database without the owner's review (`scripts/apply-geo.mjs --write`).
- Headless maps need software WebGL; the tools turn it on (`UI_GL=1` for harness scripts).
- Never print keys from `.env`; the tools only read it.

## Handing the audit to another agent

For a fresh-eyes review without edits, start the `ui-auditor` agent (`.claude/agents/ui-auditor.md`) with the screens and widths to check. It captures, reads the sheets and returns a ranked list of findings with the screenshot each comes from. Apply the fixes yourself with this loop.
