# Development progress report

Updated: 23 December 2026.

## Completed

**Foundation & platform**
- Single-package TypeScript project: Node/Express 5/`ws` server, React 19 + Vite 8 + Tailwind v4 client, Vitest tests, `tsconfig`, dev proxy, production build that serves `dist/`.
- SQLite persistence (`node:sqlite`) with session document + relational mirror tables, recovery after process restart, WAL mode. Dev/prod ports moved to 8790 (server) and 5183 (web) to avoid clashing with other local services; configurable via env.
- Shared type contracts for models, views, protocol, catalog, Smart Night planner.

**Session, teams, players, scoring**
- Session creation with 6-character code + 4-digit pair code + controller key (hashed server-side); rename; format; settings (difficulty, family-friendly, physical preference, scoring mode, default timer, default rounds, turn order).
- Dynamic teams (no hard-coded max), name/colour/icon/order/delete, players, unassigned players, join by player phone (`/api/sessions/join` + token), presence tracking. Team editor offers 40 colour swatches, a custom colour picker and 100 vector icons with quick picks.
- Score ledger with award/deduct/correction/undo/championship events, native totals, championship totals `[10,7,5,3,2,1]` with competition ranking, native vs championship standings, champion tie-breaks, reset scores, reset unused questions, cross-game persistence.
- Recovery codes (one-time, 10 min) rotate the controller key and lock out the old controller socket.

**Real-time & permissions**
- WebSocket hub with role auth, per-role state snapshots, action acks, idempotent action IDs, timer action interception, private reveal delivery only to matching player devices, ordered broadcasts, presence.
- Allowlist-based `publicView` for all 16 games; public state excludes pair code, keys, score events, reveals, settings, secrets, host-only flags.
- Pass-and-play overlay on the host phone: confirm → prompt → hide → "return the phone", hides on background/focus loss, no URL/history storage.

**Games (16 playable modules, 4,363 validated content items; 4,120 general + 243 child)**
- Quiz Night (MC, True/False, Who Am I clues with 15/10/5 scoring, Higher or Lower, Closest Answer with lock and award/closest; auto or manual scoring), Christmas Quiz (72 festive multiple-choice questions), Reverse Charades, Christmas Charades, Sound Effects Charades, Human Sculptures, Telephone Charades, Blankety Blank (majority, panel, verified-with-survey), 5 Second Challenge, Rapid Categories, Odd One Out, Emoji Decoder, Guess the Year, Fact or Fiction, Higher or Lower, Final Showdown (wagers, lock, reveal, per-team settlement).
- Fair turn planning (rotate from random start; shuffled cycles without boundary repeats), repetition avoidance with exhaustion notice, difficulty/family/physical filters, per-game config defaults and plan configs.
- Smart Game Night: 30/45/60/90-minute plans, 4–8 stages, optional shuffled middle, stage transitions, playlist-complete flow, cross-game championship.

**Timers**
- Server-authoritative absolute deadlines; start/pause/resume/extend (+15 s)/finish; automatic expiry as a state transition; late actions rejected against expired state; rearmed after restart; clients render locally from server offset.

**Clients**
- Home (hero, Start, Quick Play, How It Works, Settings modal: sound effects, background music, volume, reduced motion/high contrast/large text/extra-large/extended timers, recover host, links; speaker button in the nav).
- Setup wizard: Format → Teams (add, rename, colour/icon editor, reorder, delete) → Players (add, edit, Adult/Child + child age group) → Connect TV (code, pair code, QR, link, live status, skip allowed) → Select Game (library reused).
- Host panel: Scores tab (pairing card with QR, live TV/player status, ranked scoreboard, tap-to-adjust score sheet with +1/+5/+10/+25, deductions, custom, undo, history), Teams tab (CRUD, 40 colours + custom colour picker, 100 icons with quick picks, reorder, player assignment, two-tap delete), Games tab (search/filter, metadata, content counts, config sheet), Night tab (Smart Night, settings, recovery code, resets, end session).
- Gameplay: controller components for all seven view families, shared timer bar, game-complete podium with next playlist stage / play again / another game / end night, leave confirmation, quick score sheet, toasts, reconnect banner, ended-champion screen with reopen/fresh night.
- TV display: pairing screen, welcome with team cards, per-game TV screens for all games, podium, champion celebration with confetti, timer rings, animated score ticker, event sounds, reconnect overlay, viewport-height typography scaling, sound panel and fullscreen toggles.
- Player page: join by code, pick team, restricted home, tap-to-reveal private prompt overlay with auto-hide.
- Admin page: key unlock, paste JSON, validate, import, export, stats, sample.
- PWA: manifest, icon, service worker (production only), error boundary with friendly reload screen.

**Docs**: README, architecture, schema, permissions, game-module guide, testing, deployment (incl. casting investigation), known limitations, this report.

## Tested (observed results)

| Check | Result |
| --- | --- |
| `npm run typecheck` | passed |
| `npm run build` | passed (Vite production bundle built) |
| `npm test` | 11 files, **85 tests passed** |
| `npm run validate:content` | 4,363 accepted, 0 rejected |
| `npm run dev` | server on 8790 + web on 5183, `/api/health` and web HTTP 200 |
| Browser smoke (Chromium, manual) | Home → wizard → 4 teams + 2 players → TV pairing in second tab → Quiz Night question/answer/reveal sync with running timers → TV reload restores reveal → Reverse Charades pass-and-play privacy incl. no prompt in TV page text while acting |

Two bugs were found during the browser smoke test and fixed: config sheet crash for non-Telephone games (`playerIds` assumption), and TV reveal overflow on short viewports (now scaled by viewport height).

## Partially completed

- **Content library**: 4,363 items (4,120 general + 243 child items across ages 5–7, 8–10 and 11–13); no picture/audio rounds; Blankety Verified mode has no bundled survey data.
- **Child players**: players default to Adult and can be edited to Child with an age group (5–7, 8–10 or 11–13); games prefer age-tailored child questions and prompts, with family-friendly fallback.
- **Accessibility**: reduced motion, high contrast, larger text, extended timers, keyboard-focus styling and labelling exist; no formal WCAG 2.2 AA / screen-reader audit.
- **PWA**: built but install/offline behaviour not verified in a production build on real devices.
- **Casting**: companion browser display only; Google Cast and Apple AirPlay are investigated and documented, not implemented.
- **Automated browser E2E**: none committed; manual smoke only.

## Outstanding defects

- None known that fail the automated test suite or the manual smoke steps above.
- Unverified areas are risks, not confirmed defects: TV browsers on real hardware, iOS Safari/Android Chrome layout and audio behaviour, long sessions, other games' screens in a real browser.

## Next development priorities

1. **Browser E2E suite** (Playwright) covering the acceptance journey on mobile and TV viewports, including the `/join` page and champion screen.
2. **Content review** of the 4,363 items (independent fact-check and pruning of weaker prompts, including the child packs), sourced survey data for Blankety Verified, then picture/audio round support if licensed media is available.
3. **Casting**: Cast receiver page (public-display client) + Chrome sender; document Apple TV workaround testing on real hardware.
4. **Real-device testing pass** (Android Chrome, iOS Safari, Fire TV / Android TV browser) and accessibility audit fixes.
5. **PostgreSQL `Store` implementation** and optional Redis fan-out for multi-instance deployments.
6. **Admin console item management** (per-item edit/flag/deactivate UI, CSV import) and AI-draft helper as a server-side tool with mandatory human approval.
7. **Optional gameplay depth**: joined-player buzz-in answers, additional backlog games built on the existing quiz/charades frameworks (e.g. Memory Mayhem, Rank It, Who Am I standalone variants).
