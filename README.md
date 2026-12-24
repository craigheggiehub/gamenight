# GAME NIGHT

**One Phone. One Screen. Endless Fun.**

Game Night turns a living room into a gameshow. The host's phone is the controller, a TV browser is the shared gameshow screen, and the server keeps teams, scores, secrets and timers in sync.

- No accounts. No app store. No downloads needed to play.
- One phone holds the host controls and the private prompts.
- The TV browser only ever receives public information. Hidden answers and secret prompts are filtered **on the server**, not hidden with CSS.
- Works with a TV, with a player phone each, or with nothing but the host phone.

---

## Quick start

Requirements: **Node.js 24+** (needs the built-in `node:sqlite` module; Node 22.5+ also works) and npm.

```bash
npm install
npm run dev
```

| Address | What it is |
| --- | --- |
| http://127.0.0.1:5183 | Web app (Vite dev server) |
| http://127.0.0.1:8790 | API + WebSocket server (proxied by the web app) |

> Ports: the server uses **8790** and the web app uses **5183** by default, so they do not fight with other local projects. Override with `GAME_NIGHT_PORT` and `GAME_NIGHT_WEB_PORT`. On a cloud host that injects `PORT`, the server uses `PORT` when `GAME_NIGHT_PORT` is not set.

Production-style run (single server serving the built app):

```bash
npm run build
npm start        # http://127.0.0.1:8790
```

Want the content admin API? Start with an admin key: `ADMIN_KEY=choose-a-long-key npm run dev` (then open `/admin`).

---

## How a night works

1. **Open the app on the host phone** → *Start Game Night* (or *Quick Play* to jump straight in with two teams).
2. **Choose a format and add teams** (four sample teams are one tap away). In setup you can rename, recolour, change the icon and reorder each team. Add players and set each one as Adult or Child (with an age group for children).
3. **Connect the TV**: on the TV browser open `/display` and enter the session code + pair code shown on the phone, or type the short TV link `/d/<CODE>/<PAIR>`. To cast or mirror from a phone, tap **Open TV-safe screen** (host panel → 📺 or the lobby card): it opens a public-only screen in a new tab that never shows answers — cast or mirror that tab. You can skip the TV and play on the phone alone.
4. **Pick a game** or let **Smart Game Night** build a balanced playlist (30 / 45 / 60 / 90 minutes, optional shuffled order). Each game card and setup sheet says clearly whether answers show automatically, need a host reveal, or are judged by the host. The setup wizard also explains how each play mode handles answers.
5. **Play.** The phone shows host controls and private prompts; the TV shows the question, timer and scoreboard. Secret prompts open only after a pass-and-play confirmation ("I'm Ready" → prompt → "Hide My Prompt" → "Return the phone to the host").
6. **Switch games as often as you like.** Teams, native scores and championship points carry over. *End the Night* crowns the champion on the TV.
7. **Players on their own phones** (optional): scan the QR code on the TV welcome screen, or open the short link `/j/<CODE>` and pick a team. Player phones show the scoreboard, their team's score, private prompts and choice questions. Joined players can tap a multiple-choice answer on their phone for quiz-family choice questions and the Final Showdown question; the host sees those picks after the reveal. In Quiz Night and the other quiz-family games, only players on the team that was asked can answer, and the host can award the points only to that team (or one of its players). Use the **⚡ Points** panel to correct a score or move points later. Points come from the host: automatic game scoring, or the **⚡ Points** panel (pick give/take and 1/2/3/5/10/25/custom, then tap a team tile).
8. **Quiz-master scoring**: manual awards add **native points**. Championship points come from finished games. To rank the night by manual points, switch Scoring mode to *Native points* in Night → Gameplay.

---

## What is included

### Games (17 registered modules, all playable)

| Game | Category | Content | How points work |
| --- | --- | --- | --- |
| **Quiz Night** | Quiz | 1,000 questions: Multiple Choice, True/False, Who Am I? (clues), Higher or Lower, Closest Answer | 10 per correct answer; Who Am I? 15/10/5 by clues; Closest Answer 10 to closest; host can score manually |
| **Christmas Quiz** | Quiz | 500 festive multiple-choice questions | 10 per correct answer |
| **Reverse Charades** | Acting | 500 prompts | +1 per correct guess, team rotation |
| **Christmas Charades** | Acting | 200 random festive prompts | +1 per correct guess, team rotation |
| **Sound Effects Charades** | Acting | 300 prompts | +1 per correct guess |
| **Human Sculptures** | Acting | 250 prompts | +3 guessing team, +1 sculpting team |
| **Telephone Charades** | Acting | 200 prompts | +5 for a correct final guess |
| **Blankety Blank** | Wordplay | 500 statements | Match the Majority (1 point for each other team that matches you), Match the Panel (challenger +2, panel +1), or Verified survey (import your own sourced data) |
| **5 Second Challenge** | Quickfire | 500 categories | Short reading pause (2 s adults, 3 s with kids), then +2 for three answers in 5 seconds |
| **Rapid Categories** | Quickfire | 500 categories | +1 per valid answer in the time limit |
| **Odd One Out** | Quiz | 500 puzzles | 10 per correct answer |
| **Character Quiz** | Quiz | 100 picture questions: original super heroes, film characters, pocket creatures and video game characters (including Mario, Luigi, Peach, Bowser, Samus Aran, Master Chief, Lara Croft and many more) | 10 per correct answer; only the team that was asked can score |
| **Emoji Decoder** | Quiz | 300 puzzles | 10 per correct answer |
| **Guess the Year** | Quiz | 200 questions | 10 per correct answer |
| **Fact or Fiction** | Quiz | 500 statements | 10 per correct answer |
| **Higher or Lower** | Quiz | 500 questions | 10 per correct answer |
| **Final Showdown** | Quiz | 100 unique questions | Wager round: teams risk points before the question is shown; correct wins the wager, wrong loses it |

Content totals: **6,893 items** across 33 JSON packs in `content/` (validated by `npm run validate:content`): **6,650 general items** meeting the target for every game, plus **243 child items** (81 for each age group 5–7, 8–10 and 11–13) in three child packs. This includes **500 Christmas Quiz questions** and **100 Character Quiz picture questions**. British English, answers with explanations, no invented popularity percentages.

Every game picks questions at random from its eligible pool. It never repeats a question inside a session until that pool runs out, and it remembers recently used questions across sessions (a cooldown of 40% of the pool) so the same questions do not return for several sessions. When a child is playing, tailored child questions are used first, then unused general questions, before any question can repeat.

### Platform features

- **Front page and info**: a public landing page (`/`) and an Info page (`/info`) with creator info and a link to `https://heggie.netlify.app` for more apps. A shared page bar on Home, Host, Setup, Join, TV pairing and Info links directly to every main area, with the current page highlighted. The paired TV show screen stays clear of site links. The front page, TV pairing screen, lobby and champion screen carry **"Game Night brought to you by Helios"** branding with the Helios sun mark.
- **Short links and QR codes**: players join at `/j/<CODE>` (QR on the TV welcome screen and in the host panel); the TV display is at `/d/<CODE>/<PAIR>`.
- **Share the invite**: the lobby join card, TV pairing modal and setup wizard have a share panel with a **Share…** button (when the device supports the Web Share API), **WhatsApp**, **Email** (opens your mail app with the join link filled in) and **Copy**. The links open the player’s own WhatsApp or email app to send; the app does not send messages itself. Codes avoid ambiguous characters (no 0/O/1/I).
- **Three separate views**: controller (`/host`), public display (`/display`), restricted player device (`/join`), plus a setup wizard (`/setup`) and content admin console (`/admin`).
- **Server-authoritative everything**: one state machine in `SessionEngine`; timers store absolute deadlines; actions are idempotent (duplicate action IDs are ignored); every state change has a revision and is broadcast in order.
- **Teams without a hard-coded maximum**: name, colour, icon, players, order, active state; at least four teams; add more at any time. Choose from 40 colours and 100 icons with a quick-picks row, or use the custom colour picker for any hex colour. Colours pair with distinct icons for colour-blind players, and glyph ink switches between dark and light for readability.
- **Auditable scoring**: score events are the source of truth with game/reason, undo, corrections; cross-game totals; **native points** or **championship points** (10/7/5/3/2/1 by placement, competition ranking) so one big game does not take over the night.
- **Fair turns**: rotation with a random starting point, or shuffled cycles with no team acting twice at a cycle boundary.
- **Smart Game Night**: playlist by duration with introductions, transitions and a Final Showdown, optional randomised middle order.
- **Timers**: start, pause, resume, +15 s extend, automatic expiry, recovery across refresh/reconnect/server restart. A refresh never adds time.
- **Reconnect & recovery**: controller key stored in `localStorage`; TV reconnects with a short-lived display token (falls back to re-pairing); a one-time recovery code is created with every session, lasts for the night (24 hours), is shown in Setup and the host panel, and moves host control to another phone while invalidating the old controller immediately. The host can make a new code at any time.
- **PWA**: installable manifest + icon, service worker caches the app shell in production and never caches `/api` or `/ws`.
- **Child players**: every new player is an **Adult** by default. Tap a player in the host Teams tab (or pick Child on the join page) to change them to a **Child** and quickly choose an age group: 5–7, 8–10 or 11–13. When a child is in the session, games prefer questions and prompts written for the youngest child's age group; if a format or category has no matching child items, the game falls back to family-friendly general content. Child-only items never appear in an adult-only session.
- **Show lights and clips**: gameshow stage lighting with chased marquee bulbs around the TV and front-page hero, sweeping spotlights, a slowly turning sunburst, and coloured full-screen flashes for reveals, correct answers, wrong answers and scores. Three short silent clips in `public/videos/` (H.264 MP4, 1280×720): a **show opener** when a game gets ready (6 s), a **winner** clip when a round or the night ends (5 s), and a playful **wooden spoon** clip for the lowest-scoring team or teams (4.6 s). The TV plays them full-screen with captions and a Skip button, and they are skipped when Reduced motion is on (app setting or system setting).
- **Sound and music**: original synthesised sound effects: welcome, select, click, countdown start cue, warning beep, ticks, time-up buzzer, correct, wrong, score, round, reveal, winner and a wooden-spoon trombone. An optional **background music** track at `public/audio/background-music.mp3` preloads and starts straight away on the home screen, then loops through setup, lobby and intro screens until play starts; if the file is missing, those screens fall back to the original synthesised gameshow theme. A **champion fanfare** plays when the night ends. Countdown cues play on both the TV and the host phone: a short rising cue when a countdown starts, a beep at 10 seconds, ticks for the last five seconds (sharper for the last three) and a buzzer at zero. The TV shows a **"Tap for background music & timer sounds"** button until the browser allows audio.
- **Sound controls**: a speaker button in the host header, the TV display corner and Home opens a sound panel with separate toggles for **sound effects** and **background music**, a **volume** slider, test buttons and stop-music. Settings are saved per device. The panel also lives in Home → Settings.
- **Accessibility & settings**: reduced motion, high contrast, larger / extra-large text, extended timers (+50%, except the fixed 5-second round), keyboard focus rings, ARIA labels/live regions, colour + icon team identity.
- **Content administration**: `ADMIN_KEY`-protected API (validate, import, upsert, override/deactivate, export) and an `/admin` page for paste-JSON validate/import/export, stats, and a content review list with Flag, Hide and Restore controls.

---

## Project layout

```
content/                  33 JSON content packs (6,893 items, including 3 child packs)
docs/                     architecture, schema, permissions, game modules, testing, deployment, progress, limitations
public/                   manifest.webmanifest, icon.svg, sw.js (service worker), videos/ (3 short show clips), audio/ (optional background-music.mp3)
scripts/validate-content.ts
src/
  shared/                 types, wire protocol, game catalog + Smart Night planner
  server/
    engine/session.ts     SessionEngine: sessions, teams, players, scoring, timers, plans, recovery
    engine/types.ts       internal session model, GameModule contract
    games/                choice-quiz, charades, telephone, blankety, quickfire, final-showdown, helpers, registry
    realtime.ts           RealtimeHub: auth, actions, role-specific broadcasts, private delivery, presence
    app.ts / index.ts     Express REST + admin API + static serving + WS server
    db.ts                 node:sqlite Store (session JSON document + relational mirror tables)
    content.ts            loader, validator, admin merge, Final Showdown pack (with fallback), picker
    security.ts           token/hash/clean-text helpers
  client/
    pages/                Home, Setup, Host, Display, Join, Admin
    host/                 Lobby, Library, GamePlay (controller for every game), PlayerModeOverlay
    display/DisplayViews  TV screens for every game, welcome, podium, champion
    lib/                  socket hooks, prefs, sound synth + music, timer sounds, countdown, storage, REST client
    components/           ui primitives, QR code, error boundary
tests/                    95 automated tests (unit, integration, WebSocket, full acceptance night)
e2e/                      Playwright mobile smoke test (setup -> choose game -> dialog menu -> start)
```

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API/WS server (8790, watch mode) + Vite web app (5183) together |
| `npm run build` | Typecheck, then build the web app into `dist/` |
| `npm start` | Serve the built app + API + WS from one Node process |
| `npm test` | Run all automated tests (Vitest) |
| `npm run test:e2e` | Run the small Playwright mobile smoke test (needs Chromium, or set `PLAYWRIGHT_CHANNEL=msedge`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run validate:content` | Validate every content pack and print per-game counts |

---

## Verification status (honest summary)

Verified by running:

- `npm run typecheck` → passes.
- `npm run build` → passes (TypeScript + Vite production bundle).
- `npm test` → **11 test files, 95 tests passed** (teams/scoring, privacy, all games, timers, play modes, player points, child players, admin overrides, HTTP/WS realtime, full acceptance night with four teams, six games and a TV connection).
- `npm run test:e2e` → one Playwright mobile smoke test passed on a 390×844 viewport (Edge/Chromium): setup, recovery code shown, game dialog fits the phone screen with the Start Game footer visible, and the game starts.
- `npm run validate:content` → 6,893 items accepted, 0 rejected.
- `npm run dev` started both processes; HTTP 200 from the web app and `/api/health`.
- **Manual browser smoke test** (desktop Chromium, 23 Dec 2026): created a session through the wizard, added four teams and two players, paired a second browser tab as the TV via the QR link, opened Quiz Night from the library, answered a question and saw the reveal, explanation and +10 sync on both screens; reloaded the TV mid-reveal and the state was restored; ran Reverse Charades pass-and-play (confirm → prompt → hide → return phone → acting) and confirmed the secret prompt never appeared in the TV page text while the turn was running.
- **Manual browser check of the UX update** (desktop Chromium, 23 Dec 2026): front page and Info page render (creator link points to `https://heggie.netlify.app`); TV opened via the short `/d/<CODE>/<PAIR>` link shows the join QR code and short `/j/<CODE>` link; `/j/<CODE>` pre-fills the code, finds the session and a player joined a team (player view shows their team score); host ⚡ Points panel opened, gave +1 to The Quizmasters and the sheet showed the updated score with undo; no console errors.

Not verified yet — see [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md):

- Only one browser smoke test is committed (the mobile setup-to-start flow). Games other than Quiz Night and Reverse Charades were verified through the automated engine, WebSocket and acceptance tests, not by clicking every screen in a browser.
- Real TV hardware, Google Cast receivers and AirPlay were not tested. There is no Cast receiver app; the TV browser (or casting/mirroring the **TV-safe screen** tab opened from the host panel) is the supported display. Mirroring the host screen itself is **not** secure because it shows host secrets.
- Content volume is 6,893 items (6,650 general + 243 child items): Character Quiz has 100 picture questions with original SVG character art in `public/characters/`. There are no audio rounds yet.
- Blankety Blank's *Verified* mode has no bundled survey data (nothing is faked); it needs an imported, sourced survey pack.
- Mobile Safari / Android Chrome on physical phones were not tested in this environment; layout was checked at a 390×844 viewport.

---

## Creator

Game Night is made by Craig Heggie. More apps: [heggie.netlify.app](https://heggie.netlify.app). The same information is on the in-app Info page (`/info`).

---

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — stack choices, engine design, real-time model, decisions and trade-offs
- [Database schema](docs/SCHEMA.md) — relational mirror tables, session document, content storage
- [Controller / display permissions](docs/PERMISSIONS.md) — exactly what each role can see and do, and how it is enforced and tested
- [Game module guide](docs/GAME_MODULES.md) — plugin contract, runtime helpers, views, adding a new game and content
- [Testing](docs/TESTING.md) — how to run tests, what is covered, how to test on multiple devices
- [Deployment](docs/DEPLOYMENT.md) — build/run, environment variables, reverse proxy, admin content workflow, casting notes
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Progress report](docs/PROGRESS.md)
