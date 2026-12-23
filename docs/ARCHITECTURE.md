# Architecture

## 1. Goals that shaped the design

1. **The controller and the TV are different applications with different permissions.** Secrets must never reach a public client, not even briefly or hidden by CSS. So the server builds three different state objects and three different game views, each from an allowlist.
2. **The server is the single authority.** Teams, scores, turns, timers, reveals and game progress live in one place. Phones and TVs are renderers.
3. **Reliability over cleverness.** One process, one SQLite file, one WebSocket protocol, no message queues or caches to go stale.
4. **Adding a game is local.** A game is one module file + one catalog entry + content JSON. The engine, lobby, TV and controller shells do not change.
5. **No accounts.** Identity is a capability: a controller key, a display token or a player token.

## 2. Stack decisions

| Choice | Why | Alternatives considered |
| --- | --- | --- |
| **Node + TypeScript (one package)** | Same language on server and clients; shared types for protocol and views; `tsx` for dev/run, `tsc` for checks | Separate client/server repos (more friction, no shared types) |
| **Express 5 + `ws`** | REST for session creation/pairing/admin; WebSocket for realtime state. `ws` is small, well tested and explicit | Socket.IO (heavier, own protocol), SSE (no client→server actions) |
| **SQLite via built-in `node:sqlite`** instead of PostgreSQL | No database server is available in the target environment; zero native dependencies; one file; synchronous transactions make "read → mutate draft → save → broadcast" atomic; works in memory for tests | PostgreSQL (the recommended production database; see §9 for how to move) |
| **Session document + relational mirror tables** | The engine mutates a cloned JSON document and persists it in one transaction, so recovery after a restart is exact (timers, reveal, plan, everything). Mirror tables keep teams, players, score events, game instances, session events and devices queryable/auditable | Fully normalised writes (many tables to update per action, harder to keep atomic snapshot of an in-progress turn) |
| **React 19 + Vite 8 + Tailwind v4** | Fast dev loop, CSS-first Tailwind theme, small bundle | Next.js (SSR not needed for a realtime app), plain CSS |
| **Vitest** | Fast TS tests in the same package; fake timers for timer expiry | Jest |
| **No state library on the client** | Server state + small local state is enough; sockets push complete role-specific snapshots | Redux etc. |
| **Web Audio synthesis for sound, plus optional MP3 background music** | Synthesised effects and fanfare need no downloads or licensing; a single optional preloaded track plays from the home screen through setup, lobby and intros from `public/audio/background-music.mp3` and falls back to the synthesised theme when absent; both respect mute, volume and autoplay rules | Bundled audio for every cue |

### Why the mirror tables duplicate `state_json`

The JSON document is the source of truth for live recovery. The relational tables are written in the same transaction on every save, so they are always consistent with the document. They exist for auditing (score history, event log) and as the obvious place for future reporting or a PostgreSQL migration. Reads for gameplay always come from the document.

## 3. Server components

```
HTTP/WS clients
   │
   ├── REST (Express)  ── sessions create/recover/join, public lookup, games library, admin content, static dist/
   │
   └── RealtimeHub (ws at /ws)
          │  auth (controller key / display pair or token / player token)
          │  action → SessionEngine.applyAction → broadcast role-specific states
          │  private reveal delivery to matching devices only
          │
SessionEngine
   │  create session, join, applyAction (single state machine), timers, recovery, plans
   │  buildControllerState / buildPublicState / buildPlayerState
   │
Game modules (registry)      ContentStore      Store (SQLite)
```

### SessionEngine

- `applyAction(sessionId, action, actorRole, actionId)` is the only mutation path. It: checks the actor role is `controller`; rejects duplicate `actionId`s (idempotency); expires any due timer **before** validating the new action; clones the session; validates and applies the action to the clone; finalises (recomputes timer, schema mirror, etc.); commits with a new revision; persists; emits `onChange`.
- Unknown actions, wrong phases and invalid payloads throw `GameError` and change nothing.
- Timers are stored as absolute `endsAt` timestamps in server time. A `setTimeout` is armed for the deadline. Timer expiry is a first-class transition (`onTimerExpired` on the module), not a client message.
- `startGameInternal` calls the module's `start()` on the draft; a thrown `GameError` aborts the start atomically (no half-started game).
- `completeGame` sets phase `game_complete`, computes native round points from the score events tagged with the game instance, converts placement to championship points, appends game history and advances the Smart Night playlist stage.

### Game modules

All games implement `GameModule` (`start`, `action`, `onTimerExpired`, `publicView`, `controllerView`, `defaultConfig`, `planConfig`). Shared runtime helpers (`GameRuntime`) provide scoring (`award`), timers (`startTimer`/`stopTimer`), private reveals (`showPrivate`/`hidePrivate`), content picking with repetition avoidance, turn planning (`planTurns`) and completion (`completeGame`). See [GAME_MODULES.md](GAME_MODULES.md).

The modules are grouped into seven view families:

| Family | Module file | Games |
| --- | --- | --- |
| `choice-quiz` | `games/choice-quiz.ts` | Quiz Night, Christmas Quiz, Odd One Out, Emoji Decoder, Guess the Year, Fact or Fiction, Higher or Lower |
| `charade` | `games/charades.ts` | Reverse Charades, Christmas Charades, Sound Effects Charades, Human Sculptures |
| `telephone` | `games/telephone.ts` | Telephone Charades |
| `blankety` | `games/blankety.ts` | Blankety Blank |
| `five-second` | `games/quickfire.ts` | 5 Second Challenge |
| `categories` | `games/quickfire.ts` | Rapid Categories |
| `final-showdown` | `games/final-showdown.ts` | Final Showdown |

A startup assertion (`assertCatalogMatchesRegistry`) fails fast if the catalog and registry drift apart, and a test checks that every catalog game has playable content.

### Scoring model

- `ScoreEvent` is the only way points change: `award` (game points), `deduct` (host deduction), `correction` (custom), `undo` (negates the last reversible event and marks it undone), `championship` (placement points created when a game completes).
- `team.totalScore` = sum of non-championship events (native points, cross-game).
- `team.championshipScore` = sum of championship events. Placement table `[10, 7, 5, 3, 2, 1]`; ties share a placement using standard competition ranking (1, 1, 3, 4…); teams beyond the table get 1.
- **Championship mode** (default): standings sort by `(championshipScore, totalScore)`. **Native mode**: by `totalScore`. The champion uses the same rule; championship ties break on native total.
- `undo_score` reverses only the most recent reversible event, writing an `undo` event so the history stays auditable.
- Round scores are derived from events with the current `gameInstanceId`, never stored separately (no drift).

### Turn fairness

`planTurns(rounds, teams, mode)` produces the full turn queue up front:

- `rotate`: a random starting team, then strict rotation, so every team gets the same number of turns (±1).
- `random`: shuffled cycles of all teams (each team once per cycle); if the next cycle would start with the team that ended the previous one, the cycle is rotated to avoid a boundary repeat.

### Content store

- `ContentStore` loads JSON packs from `content/`, merges admin-imported items and overrides from SQLite, and derives the Final Showdown pool from hard quiz multiple-choice questions (`final-<id>`).
- `pick(gameType, { excludeIds, predicate, rng })` prefers items not yet served this session; when a pool is exhausted it reuses items and reports `exhausted`, which surfaces as `poolExhausted` in the views ("questions may repeat from now on"). `reset_content` clears the used list.
- Validation (`validateContentItem(s)`) enforces required fields, choices, correct answer within choices, explanations for factual formats, survey provenance for verified data, duplicate IDs and duplicate prompts. Import rejects with itemised issues.

### Smart Game Night

`GAME_CATALOG` metadata feeds `buildNightPlan(minutes, { random, preferences, rng })`:

- Stage counts: 4 (≤30 min), 6 (≤60), 7 (≤90), 8 (>90).
- Respects physical preference and family-friendly/content availability; removes games with too little content for their share of rounds; keeps Quiz Night first and Final Showdown last.
- `start_plan` stores the plan and immediately starts stage 0 with `planConfig`; finishing a game advances `plan.currentStage`; `plan_advance` starts the next stage; starting another game by hand cancels the playlist.

## 4. Real-time protocol

WebSocket endpoint `/ws`. JSON messages, typed in `src/shared/protocol.ts`:

Client → server: `auth` (role controller / display / player), `action {actionId, action}`, `ping`.
Server → client: `auth_ok` (with `displayToken` or `playerToken` when issued), `auth_error {message, code}`, `state {state, serverNow}`, `private {reveal, serverNow}`, `private_clear {revealId}`, `ack {actionId, ok, error?, code?}`, `pong`.

- **Display pairing**: first connection uses `sessionCode + pairCode` and receives a random `displayToken` (stored in `sessionStorage`). Reconnects use the token. If the token is stale (e.g. session reset), the display falls back to pairing again.
- **Player devices**: `/api/sessions/join` creates the player and returns a `playerToken`; the socket authenticates with it and is bound to the session, player and team.
- **Controller rotation**: a controller socket is bound to the `controllerKeyHash` it authenticated with. When recovery rotates the key, the old socket is rejected on its next message and closed immediately by the broadcast check, and the old key fails authentication.
- **Delivery**: every committed action broadcasts fresh `state` snapshots to the controller socket(s) and all display and player sockets of that session. `serverNow` lets each client compute a clock offset for timers.
- **Private reveals**: `session.privateReveal` targets a team, a player or the host. It appears in the controller's state (so the pass-and-play overlay can show it) and is sent as a `private` message only to player devices whose player/team matches the target. Public displays never see it. `private_clear` is sent to those devices when the reveal closes.
- **Presence**: the hub tracks connected display and player sockets per session and includes `presence {displays, players}` in controller state.
- **Idempotency**: the client generates a `crypto.randomUUID()` action ID per button action. Re-sending the same ID returns `ok` without applying anything again; the engine also keeps a bounded list of recent action IDs. A button that fails validation returns `ack ok:false` with a human message; nothing changes.

### Timers on clients

The server never streams per-second ticks. Clients store `offset = serverNow − Date.now()` from each `state` message and compute `remaining = endsAt − (Date.now() + offset)` locally every 100 ms. Paused timers use `remainingMs`. Consequences:

- A refresh, reconnect or background tab cannot add time: the deadline is on the server.
- Extend, pause and resume are server actions that change `endsAt`/`remainingMs` and broadcast a new state.
- When the deadline passes, the server fires `onTimerExpired` at the deadline (a `setTimeout` armed on commit and re-armed on process start from persisted sessions). If an action arrives after the deadline but before the timer callback ran, the engine expires the timer first, then validates the action, so late answers cannot sneak in.

## 5. Client architecture

- `pages/Home` — hero, Start / Quick Play / How It Works / Settings, links to display, join, recover host, admin.
- `pages/Setup` — five-step wizard (Format → Teams → Players → Connect TV → Select Game) reusing the same socket hook and game library as the host panel.
- `pages/Host` — opens the controller socket from `localStorage` credentials; shows reconnect banner; routes to Lobby, GamePlay, pass-and-play overlay, ended screen; hosts the global score sheet and toasts.
- `pages/Display` — pairs with code+pair (or QR link), stores the display token per tab, renders the TV views, scales the TV typography with viewport height (designed for 1080p, fits 720p/laptop), plays event sounds and countdown ticks, reconnects automatically.
- `pages/Join` — find session → pick name/team → player socket with restricted view; private prompt overlay with tap-to-reveal and hide-on-background.
- `host/GamePlay` — one controller component per view family plus a shared game-complete panel (podium, next in playlist, play again, another game, end night) and a timer bar (pause/resume/+15 s).
- `host/PlayerModeOverlay` — full-screen private mode: confirm recipient → show prompt → hide → "Return the phone to the host". Hides the prompt when the tab loses visibility or focus; no URL or history state ever contains the secret.
- `display/DisplayViews` — pure renderers for public state: welcome, per-game TV screens, podium and champion screens; no host controls and no secret fields exist in the data they receive.
- `lib/socket.ts` — `useControllerSocket`, `useDisplaySocket`, `usePlayerSocket`: auth handshake, typed message dispatch, action promise map with timeouts, auto-reconnect with capped exponential backoff (0.5 s → 5 s), fatal handling on `auth_error`.
- `lib/useCountdown.ts` — server-offset countdown hook.
- `lib/prefs.tsx` — sound effects, background music, volume, reduced motion, high contrast, larger/extra-large text, extended timers; applied as `data-*` attributes on `<html>` and CSS.
- `lib/sound.ts` — Web Audio synthesis of sound effects (welcome, select, click, warn, tick, tickUrgent, time-up, go, correct, wrong, score, round, reveal, winner) and the `champion` fanfare. The looping `background` music on the home, setup, lobby and intro screens preloads `public/audio/background-music.mp3` into the Web Audio API and falls back to the synthesised intro theme if the file is missing. It retries as soon as the first user gesture unlocks audio; sound effects and music have separate preferences plus a shared volume that updates live; never the only carrier of information.
- `lib/useTimerSounds.ts` — shared countdown audio hook used by the TV timer (`TvTimer`) and host timer (`HostTimer`): warning beep at 10 seconds, a tick each second for the last five, a sharper tick for the last three, and a time-up buzzer when a running timer expires.
- `components/SoundControls.tsx` — `SoundControls` panel (effects toggle, background music toggle, volume slider, test effect, test background music, stop music) and `SoundButton` opener used in the host header, TV display corner and Home.
- `components/ErrorBoundary` — shows a friendly recovery screen with reload if a render ever throws.

### PWA

- `public/manifest.webmanifest`: standalone display, portrait/landscape, theme/background colours, SVG icon.
- `public/sw.js` (registered on production builds only): network-first for navigations with cached shell fallback; cache-first for fingerprinted `/assets/*`; never touches `/api` or `/ws`.
- `public/videos/`: three short silent H.264 MP4 show clips: `show-open.mp4` (show opener), `winner.mp4` (round/night winner) and `loser.mp4` (playful wooden spoon). `components/Helios.tsx` renders the Helios brand, marquee bulbs, TV stage lights and the full-screen `TvClipOverlay`; `pages/Display.tsx` queues clips from public state events and plays the matching Web Audio cues.
- Live gameplay needs the server; the cached shell only helps the app open quickly/offline gracefully.

## 6. Security model (summary)

- Controller key, recovery codes, display tokens and player tokens are random (≥192 bits for keys/tokens) and stored as SHA-256 hashes server-side (the controller key hash lives in the session document for the rotation check).
- Recovery codes: 8 characters from an unambiguous alphabet, one-time, created automatically at session start with a 24-hour expiry, rotate the controller key, invalidate old sockets.
- Pair code (4 digits) is required in addition to the 6-character session code to pair a display; public session lookup (`/api/sessions/code/:code`) exposes only session name, format, teams and player counts — never keys or answers.
- Admin endpoints require `ADMIN_KEY` (header `x-admin-key` or `?key=`); the API returns 403 when unset, and the web app has no admin links in player/display views.
- All text inputs are trimmed/sanitised and length-limited; numbers are range-checked. React escapes all rendered text.
- WebSocket payloads capped at 64 KB.

## 7. Failure handling

| Failure | Behaviour |
| --- | --- |
| Controller refreshes | Credentials in `localStorage`; socket reconnects; full controller state snapshot restores the screen. |
| Controller loses network | Banner "Connection lost — reconnecting"; buttons reject with a clear message; reconnect restores state; timers keep running on server deadlines. |
| TV refreshes / disconnects | Game continues on the controller; TV reconnects with its token (or re-pairs) and receives the current public snapshot. Never contains secrets. |
| TV reconnects mid-reveal | Snapshot is rebuilt from the module's public allowlist; a hidden prompt is still absent. |
| Phone backgrounded during pass-and-play | Overlay hides the prompt when the tab becomes hidden/blurred and requires a deliberate re-show or hide-and-return. |
| Duplicate taps / retries | Same action ID → ignored. Different ID but invalid phase → clear error, nothing changes. |
| Server restart | Sessions load from SQLite on startup; timers are re-armed from absolute deadlines; overdue timers expire on load/next action. |
| Host phone dies / switches | New phone enters the recovery code on Home → Recover Host; old controller is locked out. |
| Game left mid-way | `abort_game` clears the game; teams and native scores already awarded stay; no championship points for the unfinished game. |
| Team deleted mid-game | Engine aborts the game and clears private reveals that referenced it; scores stay. |
| Player removed / changes team | Private reveals targeting that player are cleared; join token stays bound to the player for session access. |

## 8. Testing architecture

Vitest tests call `createApp({ dbPath: ':memory:', contentDir, serveStatic: false, rng: seededRng(...) })` and either drive `engine` directly or connect real WebSocket clients (`tests/realtime.test.ts`, `tests/acceptance.test.ts`). Timers use Vitest fake timers with explicit system time. See [TESTING.md](TESTING.md).

## 9. Trade-offs and growth path

- **SQLite vs PostgreSQL.** `node:sqlite` gives a dependency-free, transactional single file that suits a home server or a small hosted instance. For multi-instance deployments, replace `Store` with a PostgreSQL implementation of the same methods and keep the JSON document as the transactional row (or normalise writes); the engine does not know which store it uses. There is no multi-process WebSocket fan-out server here; run one Node process per database.
- **Snapshot broadcasts vs deltas.** Every action sends the full role-specific state. Snapshots are simple, self-healing and small enough at this scale (a controller state is a few KB); a delta protocol would be an optimisation, not a correctness fix.
- **Content in JSON files + admin SQLite overlay.** Simple to review and version in git; admin imports are instantly live and persist across restarts. A full CMS would replace `ContentStore`'s load/merge step.
- **No AI generation endpoint.** Drafting content with an AI is deliberately left as an external step: drafts go through the existing import validation and human review (see DEPLOYMENT.md). The game never needs an AI key at runtime.
