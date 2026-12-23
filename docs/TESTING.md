# Testing

## Running the automated tests

```bash
npm test              # all tests (Vitest, run once)
npm run test:watch    # watch mode
npm run test:e2e      # small Playwright mobile smoke test (Chromium, or PLAYWRIGHT_CHANNEL=msedge)
npm run typecheck     # TypeScript only
npm run validate:content
```

Last verified run (23 Dec 2026): **11 test files, 85 tests passed**, plus the mobile Playwright smoke test (`e2e/mobile-setup.e2e.ts`), a clean `npm run typecheck` and `npm run build`.

Tests run in Node with Vitest. The app is created in-process with `createApp({ dbPath: ':memory:', contentDir, serveStatic: false, rng: seededRng(seed) })`; real HTTP and WebSocket clients connect to an ephemeral port (`app.listen(0)`).

## Test files and what they cover

| File | Focus |
| --- | --- |
| `tests/teams-scoring.test.ts` | Team CRUD (create, rename, recolour, reorder, delete; more than four teams), players and team assignment, awarding/deducting/correcting/undoing points, duplicate-award guard, auditable history, competition ranking (1,1,3,4), championship vs native mode, champion tie-breaks (championship then native), cross-game score persistence, `reset_scores`, recovery-code rotation, controller key secrecy, session permissions |
| `tests/privacy.test.ts` | For every registered game in every reachable phase: public state and public views contain no `secret`, no correct answer/explanation before reveal, no hidden clues, no prompt before the reveal stage, no pre-reveal answers/wagers/survey; controller views do contain what the host needs; private reveals target the right recipient and are cleared on close/abort; deletion/removal cleanup; player state never contains secrets |
| `tests/games.test.ts` | Every catalog game has a module and playable content with explanations; full scripted playthroughs with a seeded RNG: Quiz Night (all five formats, auto and manual scoring, clue progression, closest answer, timer expiry path), Christmas Quiz, Reverse/Sound Effects/Human Sculptures charades, Telephone Charades chain, Blankety Blank majority/panel/verified (verified exercised with a fixture survey item), 5 Second Challenge, Categories, Final Showdown (wagers, cap, lock, reveal, judgments), plus rotation fairness and `abort_game` behaviour |
| `tests/timers.test.ts` | Server-authoritative deadlines with fake timers and explicit system time: expiry fires once and transitions the game, paused timers do not expire, resume continues from remaining time, extend adds time, refresh/reconnect see the same deadline, late actions after the deadline are rejected/handled in the expired state, timer state is rebuilt after a simulated restart |
| `tests/realtime.test.ts` | Real HTTP + WS: health, games library + content counts, admin API guard (403 without `ADMIN_KEY`, import validation with key); controller↔display sync of teams/scores; TV reconnect restores state; wrong pair codes/stale tokens rejected; charades prompt never sent to TV, including when the TV reconnects mid-reveal; player device receives `private` only when targeted and its actions are refused; controller key checks + recovery moves control (old socket receives `auth_error controller_moved`, produces no successful action, old key fails); duplicate action IDs and simultaneous actions never double-award; invalid action returns a clear error and no state change |
| `tests/server-ops.test.ts` | Health storage status and commit field, `HEAD /` support, per-IP session-creation rate limit (429), and 24-hour old-session cleanup including mirror rows |
| `tests/admin-override.test.ts` | Admin content review overrides: flag, hide and restore an item, keeping notes and stats accurate, including restoring a hidden item |
| `tests/acceptance.test.ts` | The full acceptance night: four teams, eight players, a TV connected, six different games (Quiz Night ×4 turns, Reverse Charades ×4, Blankety Blank majority, Sound Effects Charades, Telephone Charades with all 8 players, Final Showdown with wagers 7 and 5) played live over WebSocket. Checks: every team gets exactly one turn in the rotation games; native totals equal the controller's; championship points were earned by every team; TV order equals controller order; the champion is computed with the documented rule; and **every message the TV ever received is audited** for privacy (role `public`, no `session`, no `privateReveal`, no pair/controller key, no view `secret`, no host-only flags) |

Shared helpers: `tests/helpers.ts` (content dir, seeded RNG, fixture content builders) and `tests/ws-helpers.ts` (`WsTestClient`, `ControllerDriver`, `connectDisplay`, `postJson`, `waitUntil`).

### Determinism notes

- Seeds are fixed; `SessionEngine` and `RealtimeHub` take an injectable RNG and clock.
- Tests that need to move time use `vi.useFakeTimers()` + `vi.setSystemTime(...)` and drive the engine directly; WebSocket tests use real timers but short waits, and an in-process engine call where a test needs to expire a timer.

## What the automated tests do **not** cover

- Only one small browser test is committed (`e2e/mobile-setup.e2e.ts`): phone setup -> recovery code visible -> choose game -> dialog menu inside the viewport -> start game. Other UI flows were smoke-tested manually in Chromium (see below); adding more Playwright journeys is still recommended.
- No physical mobile devices (iOS Safari, Android Chrome) or real TVs were tested.
- No load/stress testing (many concurrent sessions or displays).
- Accessibility is implemented (ARIA labels, focus styles, reduced motion, contrast modes, keyboard-operable buttons) but has not been audited with a screen reader or an automated axe scan.

## Manual browser smoke test performed (23 Dec 2026)

Environment: local Chromium via the Freebuff preview panel at a 390×844 mobile viewport for the controller and a second browser tab (~920×660) for the TV, against `npm run dev` (web :5183, server :8790).

Steps that were actually performed and observed:

1. Home screen loads and renders; no console errors.
2. *Start Game Night* → chose default format → *Create Session* (REST create, controller key saved, controller WS authenticated) → step 2 appeared.
3. *✨ Add 4 sample teams* added Team Legends, The Brainiacs, Quiz Wizards, The Underdogs over WS; added players "Craig" (Team Legends) and "Emma" (The Brainiacs).
4. TV step showed the session code, pair code and QR/link. Opened the display link in a second tab → TV showed "WELCOME TO GAME NIGHT!" with the four teams and players; the host step switched to "TV connected".
5. Host panel → Games tab → Quiz Night → config sheet → Start. Both host and TV showed the intro card. Host *Start* → question displayed with a running countdown on both sides (different moment values due to screenshot timing) and active team "The Brainiacs".
6. Captured the TV page text before the reveal: the correct-answer marker and explanation were absent. Tapped the correct answer on the host → host and TV both revealed the answer, explanation and "+10"; TV ticker bumped The Brainiacs to 10.
7. Reloaded the TV tab during the revealed state → TV reconnected and restored the same revealed screen.
8. Left the quiz, started Reverse Charades → intro → handoff → *Open Private Prompt*. Overlay showed the "pass the phone" confirmation with no prompt. *I'm Ready* → prompt "Going through a car wash" visible on the phone only; TV page text contained "Team Legends, get ready…" and no prompt. *Hide My Prompt* → "Prompt Hidden. Return the phone to the host." → *Done* → *Start Timer & Begin Turn* → TV showed "Act it out!" with the countdown and a correct-guesses counter; TV page text contained no prompt (`carwash` check false).
9. During this session two real bugs were found and fixed: (a) the game config sheet crashed when opened for any non-Telephone game because the player-chain code ran unconditionally; (b) the TV reveal layout overflowed on a shorter viewport (text overlapped the score ticker) — TV typography now scales with viewport height.

Not covered by this manual pass: the other eleven games in the browser, the `/join` player page, `/admin`, the ended/champion TV screen, recovery between two real phone browsers (covered by WS tests), and the service worker in a production build.

## Multi-device testing guide

To test by hand on your network (note: the dev server binds to `127.0.0.1`, so for phones on the LAN either run behind a reverse proxy/TLS or use a tunnelling tool; see [DEPLOYMENT.md](DEPLOYMENT.md)):

1. **Host phone**: open `/setup`, create a session with four teams.
2. **TV**: open `/display` in another browser and pair with the session + pair codes.
3. **Player phone(s)**: open `/join?code=<code>`, pick a team, join.
4. Play **Quiz Night**: check the TV updates without refreshing; check the phone shows the correct answer marker before the reveal while the TV does not.
5. Play **Reverse Charades**: confirm the TV never shows the prompt; open DevTools → Network → WS on the TV tab and confirm the public frames never contain the prompt.
6. Play **Telephone Charades** with a joined player first in the chain: their phone should offer "Tap to Reveal" and no other phone should get a private message.
7. **Refresh** the host phone mid-question: the countdown continues from the server deadline (no extra time). Refresh the TV mid-turn: state restored.
8. **Recover host**: create a recovery code on the host phone (Night tab), open `/` on a second phone → *Recover Host* → enter the code. The first phone should show "Host control is not available on this phone" and the second should control the session.
9. **Smart Game Night**: Night tab → *Surprise Me: 30 Minutes* → verify stage 1 starts, each game completion offers the next stage, and the TV shows playlist progress.
10. **End the night**: verify the champion screen on TV, *Reopen the night* on the phone, and *Start a fresh night*.
