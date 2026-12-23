# Controller and display permissions

Game Night has three visibility levels. This document states exactly what each role receives and can do, and where it is enforced and tested.

> **Core rule:** the server never sends secrets to the wrong client. Filtering is done in `SessionEngine.buildControllerState / buildPublicState / buildPlayerState` and in each game module's `publicView` (an allowlist). Clients never receive hidden data and hide it with CSS.

## 1. Roles

| Role | Interface | Authenticated by | Connection |
| --- | --- | --- | --- |
| **Controller (host)** | `/host`, `/setup` | `sessionId` + `controllerKey` (random 256-bit secret, generated at session creation, kept in the phone's `localStorage`, stored server-side only as SHA-256 hash) | WebSocket `/ws` role `controller` |
| **Public display (TV)** | `/display` | 6-character `sessionCode` **plus** 4-digit `pairCode`, issued a random `displayToken` stored in the tab's `sessionStorage` for reconnects | WebSocket `/ws` role `display` |
| **Player device (optional)** | `/join` | `sessionId` + `playerId` + `playerToken` from `POST /api/sessions/join` | WebSocket `/ws` role `player` |
| **Content admin** | `/admin` | `ADMIN_KEY` (header `x-admin-key`), disabled with 403 when unset | REST only |

Recovery: `POST /api/sessions/recover` with a one-time 8-character recovery code returns a **new** `controllerKey` for the same session and immediately invalidates the old one. A code is created automatically when the session starts, lasts 24 hours, and can be replaced at any time by the controller via `create_recovery`. A public session code can never be used to gain host control.

## 2. What each role receives

### Controller state (`role: 'controller'`)

- Session: id, code, pair code, name, status, format, teams (with native + championship totals, order, players), players, settings, score history (last 200 events), game history, used content count (ids list), plan, champion, recovery code + expiry.
- Current game: game id/name/icon, phase, round/totalRounds, activeTeamId, timer, **controller game view** (includes secrets: correct answer, explanation, hidden clues, secret prompt, `promptStatus`, per-team answers, wagers, expected team, canReveal flags), result.
- `privateReveal` (title, prompt, note, target) — used for the pass-and-play overlay.
- Presence: connected displays and player devices.

### Public display state (`role: 'public'`)

| Field | Included? |
| --- | --- |
| Server time, revision, session id, session name, status, format, scoring mode | yes |
| Teams: id, name, colour, icon, native total, championship total, round score, active flag, position, player **names** | yes |
| Game envelope: game id, name, icon, phase, round, totalRounds, activeTeamId, timer, **public game view**, result when complete | yes |
| Game history (game name/icon/winners), champion, plan summary (title, stage numbers, next game name) | yes |
| Pair code, controller key/hash, recovery code, raw score events, settings, player tokens | **never** |
| `privateReveal` / private prompts / player devices | **never** |
| In game views: `secret` (correct answer before reveal, explanation before reveal, unrevealed clues), secret charade/telephone prompt before its reveal phase, per-team answers before the reveal, survey data before reveal, wager amounts, host flags (`promptStatus`, `canReveal`, `answersSoFar`, `expectedTeamId`, `judged`, `upcomingCategory`) | **never** |

Each module builds its public view from an allowlist:

| Game | Public display sees | Never before the right moment |
| --- | --- | --- |
| Quiz family | Format label, category, prompt, choices (labels only), revealed clue list, answer + explanation only when `revealed`, closest-answer guesses only after lock | Which choice is correct, explanation, unrevealed clues, team answer, `secret` |
| Charades | Team, variant, variation, timer, correct count, handoff message | Prompt (shown only at `result` via `revealedPrompt`) and only after the controller ends the turn |
| Telephone Charades | Chain names, actor/receiver, final player, timer | Original prompt (only at `result`), final guess until result |
| Blankety Blank | Statement, which teams have locked in (ids), mode labels, panel/challenger ids | Answer texts, points, survey data until `revealed` |
| 5 Second Challenge / Categories | Category once the turn is running, timer, counts, result message | The category during `ready` (public prompt is null; controller gets `upcomingCategory`) |
| Final Showdown | Category, prompt and choices only after wagers are locked, wagers/judgments only after reveal | Question and choices during wagering; correct answer/explanation until reveal |

### Player device state (`role: 'player'`)

- Own name, team (id/name/colour/icon), the public scoreboard, game name/phase/round/active team name, session status, champion. No host controls, no settings, no private session fields, no secrets.
- For choice questions, the player also gets the TV-safe question view (prompt and choices only), their own pick (`myAnswer`) and whether their phone may answer now (`canAnswer`). For quiz-family games, `canAnswer` is true only for players on the active team while answers are open; Final Showdown is open to all players. The correct answer and explanation stay hidden until the same reveal shown on the TV. In TV + scoreboard mode other games send their public view as before.
- A player device additionally receives a `private` message **only** when `session.privateReveal.target` matches that player (`kind: 'player'`, same player id) or that player's team (`kind: 'team'`). `private_clear` removes it when the reveal closes. Reveals targeting the host or other teams are not sent to them.

## 3. Who can do what

| Action | Controller | Display | Player device |
| --- | --- | --- | --- |
| Create session, rename, change format/settings | ✅ | ❌ | ❌ |
| Add/edit/delete/move teams, add/edit/remove players | ✅ | ❌ | ❌ (players join themselves via REST, then are managed by host) |
| Award/deduct/correct/undo/reset scores | ✅ | ❌ | ❌ |
| Start/leave games, Smart Night plan | ✅ | ❌ | ❌ |
| Game actions (answer, reveal, verdict, correct, next…) | ✅ | ❌ | ❌ |
| Pick a choice answer on a joined phone (`player_action`) | ❌ | ❌ | ✅ (only for themselves; choice questions only, while answers are open, and quiz-family only on the active team) |
| Pause/resume/extend timers | ✅ | ❌ | ❌ |
| View hidden prompts/answers | ✅ (host view + private overlay) | ❌ | only when targeted by a reveal, after tapping reveal |
| Create recovery code / end / reopen session / reset content | ✅ | ❌ | ❌ |
| Receive public state | ❌ (host gets richer state) | ✅ | restricted subset |
| Send any state-changing message over WS | ✅ `action` | ❌ rejected | ❌ rejected |

Enforcement points:

- `RealtimeHub`: only `controller` sockets may send `action`; display and player messages are refused and logged as protocol errors. Each controller socket is bound to the `controllerKeyHash` it authenticated with; after recovery the old socket is rejected/closed.
- `RealtimeHub`: player sockets may send `player_action` only. That path calls `SessionEngine.applyPlayerAction` with the authenticated player id; it refuses expired/revealed turns, invalid choices, non-choice questions, quiz-family answers from a team that was not asked, and players who left. It cannot award points, reveal answers or change the session.
- `choice-quiz`: `award_team` accepts only the active team and `award_player` accepts only a player on the active team. The host UI shows only those buttons; the Points panel remains the host-only way to correct or move scores.
- `SessionEngine.applyAction`: `actorRole !== 'controller'` throws `forbidden` before anything else; unknown/out-of-phase actions throw `GameError`.
- REST: `/api/sessions/recover` requires the recovery code; `/api/sessions/join` only creates a player for a non-ended session by code; `/api/sessions/code/:code` returns name/format/teams(+player counts) and 404 otherwise; admin routes require `ADMIN_KEY`.

## 4. Pass-and-play private mode (on the controller phone)

Some games show a secret on the controller phone itself (Reverse/Sound Effects Charades prompt, Telephone first-player prompt). The rules:

1. The server stores the prompt as `privateReveal`; it is sent to the controller and to matching player devices only. The controller's pass-and-play overlay replaces the host UI.
2. **Confirm before reveal**: the phone shows "Pass the phone to <team/player>" and "Only the person meant to see this should look". The prompt is rendered only after "I'm Ready".
3. **Hide deliberately**: "Hide My Prompt" calls the game's `close_prompt`; the overlay then shows "Prompt Hidden. Return the phone to the host." and requires "Done — I've Handed It Back" before host controls return.
4. **Focus loss hides the secret**: if the tab becomes hidden or the window loses focus while the prompt is showing, the prompt is replaced by "Prompt hidden" until re-shown deliberately or hidden.
5. **No URL/history leak**: the overlay is component state — nothing is put in the URL, history or storage, so back/forward cannot revisit a secret. If the game advances or is aborted elsewhere, the reveal is cleared by the server.
6. **TV safety**: while a prompt is open, being viewed, or the turn is running, the TV's public view contains no prompt. The TV only receives `revealedPrompt`/`originalPrompt` in the `result` stage.

**Real-world limitation:** one phone cannot stop someone standing next to the recipient from reading the screen. The UI mitigates (confirmation, hide, background hide, distinctive private mode) but gameplay/room instructions must still do their part ("everyone else look away / no peeking"). Joined player phones remove this issue for players who use `/join`.

## 5. Display pairing and reconnection

- First connection: `auth { role: 'display', sessionCode, pairCode }`. Wrong/missing code → `auth_error` with a generic message (no hint about which part was wrong), connection closed.
- On success the server creates a `devices` row (`role: display`, hashed token) and returns a `displayToken` in `auth_ok`. The tab stores it in `sessionStorage`; reconnects authenticate with the token. A stale token falls back to code+pair once.
- A display can only receive state for its own session. Multiple displays per session are allowed (presence count shown to the host).
- If the TV disconnects: the game, timers (server deadlines), scores and reveals continue. On reconnect the TV receives the current public snapshot, which is built by the same allowlist — during an open prompt or active charade turn it still contains no secret.
- Displays have no action endpoint; they cannot award points or advance games.

## 6. What is tested automatically

`tests/privacy.test.ts` (engine-level) and `tests/realtime.test.ts` / `tests/acceptance.test.ts` (real WebSocket traffic) verify, among others:

- Public state and all public game views in every phase contain no `secret`, unrevealed answer/explanation, hidden charade prompt, pre-reveal Blankety answers, or pre-lock Final Showdown question.
- The TCP-level message log of a TV client during a full charades handoff (including a TV reconnect mid-reveal) never contains the prompt; the prompt appears only after the result stage.
- A player device receives a `private` message only when targeted, receives no private message for other targets, and has its `next_actor`/`award_score`-style actions refused; player state snapshots never contain a secret prompt.
- A joined player can send a choice answer from their phone; only that player's view shows their pick, and the host sees the player answer list only after the reveal.
- Wrong controller keys, wrong pair codes and stale display tokens are rejected.
- Recovery rotates the controller key: the old socket receives `auth_error controller_moved`, produces no successful actions, the old key fails to authenticate, and the new controller works.
- Duplicate action IDs and simultaneous actions never double-award.
- The acceptance night audits **every** message the TV ever received (role `public`, no `session`, no `privateReveal`, no pair/controller key, no view `secret`, no host-only flags).
