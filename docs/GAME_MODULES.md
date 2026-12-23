# Game module development guide

Every game in Game Night is a **module** registered in `src/server/games/index.ts` and described by one entry in `src/shared/gameCatalog.ts`. The engine, lobby, TV renderers and controller shell are generic. Most new quiz-style games need **no new client code at all**.

## 1. The contract

```ts
// src/server/engine/types.ts
export interface GameModule {
  id: string;
  meta: GameMeta;

  /** Set up a new instance on the draft session: phase, totalRounds, round, state, first turn. */
  start(rt: GameRuntime, config: Record<string, any>): void;

  /** Public projection for the TV. ALLOWLIST ONLY — never spread raw state. */
  publicView(rt: ViewRuntime): PublicGameView;

  /** Host-only projection (may include secrets). Sent only to authenticated controllers. */
  controllerView(rt: ViewRuntime): ControllerGameView;

  /** Handle a game action. Throw GameError for anything that is not valid right now. */
  action(rt: GameRuntime, action: GameAction): void;

  /** Called by the engine when the game's timer reaches its deadline. */
  onTimerExpired(rt: GameRuntime): void;

  /** Default configuration built from session settings (used by the lobby and Play Again). */
  defaultConfig(session: InternalSession): Record<string, any>;

  /** Configuration for a Smart Night stage with a target number of rounds. */
  planConfig(session: InternalSession, rounds: number): Record<string, any>;
}
```

### `GameRuntime` helpers

| Helper | Purpose |
| --- | --- |
| `rt.config` | The normalised config stored at `start` (getter; read-only view of `instance.config`) |
| `rt.pickItem(gameType, predicate?)` / `rt.pickItemAny(gameTypes, predicate?)` | Choose an unused item (respecting session difficulty/family filter via your predicate), records it in `usedContentIds`, returns `{ item, exhausted }` or `null` |
| `rt.award(teamId, delta, reason)` | Write an `award` score event tagged with this game instance; `totalScore`/`roundScore` update automatically |
| `rt.startTimer(ms, label?)` / `rt.stopTimer()` | Server-authoritative timer (absolute deadline) |
| `rt.showPrivate(target, title, prompt, note?)` / `rt.hidePrivate()` | Open/close a `privateReveal` for a `{kind:'team'|'player'|'host', id}` target |
| `rt.completeGame()` | Finish the game: phase `game_complete`, compute native round points from this instance's events, placement → championship points, append history, advance Smart Night |
| `rt.planTurns(rounds)` | Build a fair turn queue (rotation or shuffled cycles per `settings.teamOrder`) |
| `rt.team(id)` / `rt.activeTeams()` | Look up a team / active teams in order |
| `rt.session`, `rt.instance`, `rt.content` | Read-only access to session (settings, teams, players), the instance (`phase`, `round`, `totalRounds`, `activeTeamId`, `timer`, `state`, `config`), and the content store |
| `rt.now`, `rt.rng` | Injected clock and RNG (deterministic in tests) |

### Engine guarantees you can rely on

- `start`, `action` and `onTimerExpired` run on a **draft clone**; throwing `GameError` (or any error) rolls everything back. Nothing is persisted or broadcast on error.
- A due timer is expired **before** a new action is validated. Timers fire exactly once (the engine guards repeated expiry).
- After your handler returns, the engine recomputes timer state, writes the relational mirror and broadcasts fresh role-specific snapshots. You never send messages yourself.
- If `rt.completeGame()` is called inside an action/timer handler, the engine finalises the result; do not mutate state afterwards.
- An action sent after completion is rejected ("This game has finished") before your module is called.

## 2. Views and the privacy allowlist

`PublicGameView` and `ControllerGameView` are discriminated unions on `kind` in `src/shared/types.ts`:

`choice-quiz` · `charade` · `telephone` · `blankety` · `five-second` · `categories` · `final-showdown`

Rules for module authors:

1. `publicView` must build a new object field by field. Never `return { ...state }`. Treat anything not explicitly copied as secret.
2. Put secrets (`correctAnswer` before reveal, `explanation` before reveal, full clue list, prompts, per-team answers before the reveal, wagers, survey data before reveal) only in `controllerView` (e.g. under `secret`) or in `state` (which is never sent raw).
3. `controllerView` can start from the public view and add host-only fields, as the bundled modules do (`{ ...publicView, secret, … }`).
4. The client renderers (`src/client/host/GamePlay.tsx`, `src/client/display/DisplayViews.tsx`) expect the field names of the existing view types. If you add a genuinely new `kind`, you must add a controller component and a TV component; if you reuse a `kind`, no client changes are needed.
5. Tests (`tests/privacy.test.ts`) scan every phase of every registered game for keys named `secret`/`correctAnswer`/`explanation` before reveal etc. in public views. New modules are automatically included.

## 3. State machine discipline

Model your game as explicit phases (`instance.phase`) and validate the phase in every action branch. The bundled patterns:

| Module | Phases | Actions |
| --- | --- | --- |
| `choice-quiz` (Quiz Night + 6 pick-one quiz games) | `intro` → `question` → (`clue_revealed` stays `question` with a counter) → `revealed` (verdict / closest award) → next turn or `game_complete` | `start`, `next_clue`, `answer{choice}`, `submit_guess{teamId,value}`, `lock_guesses`, `reveal{skip?}`, `verdict{result}`, `award_closest`, `next` |
| `charades` (Reverse, Sound Effects, Human Sculptures) | `intro` → `handoff` → `ready` (prompt hidden) → `acting` → `result`; sculptures: `prep` → `guess` → `result` | `start`, `set_guesser{playerId|null}`, `open_prompt`, `close_prompt`, `begin_turn`, `correct`, `undo_correct`, `finish`, `end_prep`, `finish_guess{guesserTeamId}`, `next` |
| `telephone` | `intro` → `handoff` → (open/close prompt) → `acting` (actor i) → `final_guess` → `result` | `start`, `open_prompt`, `close_prompt`, `next_actor`, `finish_guess{guess}`, `verdict{correct}`, `next` |
| `blankety` | `intro` → `submitting` (majority/verified; panel: panel teams) → `challenger` (panel) → `revealed` | `start`, `submit_answer{teamId,text}`, `reveal_answers`, `next` |
| `quickfire` 5 Second | `intro` → `ready` → `reading` (2 s, or 3 s with kids) → `playing` (5 s fixed) → `result` | `start`, `begin`, `judge{success}`, `next` |
| `quickfire` Categories | `intro` → `ready` → `playing` → `result` | `start`, `begin`, `add_point`, `remove_point`, `finish`, `next` |
| `final-showdown` | `intro` → `wagering` → `question` (all wagers locked) → `revealed` (per-team judgments) → `game_complete` | `start`, `set_wager{teamId,amount}`, `lock_wagers`, `reveal`, `judge_team{teamId,correct}`, `next` |

Generic timer actions are intercepted by the engine before your module sees them: `pause_timer`, `resume_timer`, `extend_timer{seconds}` (as game actions, i.e. `{type:'game', action:{type:'pause_timer'}}`).

### Points and championship

- Award native points with `rt.award(teamId, delta, reason)`; points are written to the score ledger immediately and appear as the team's **round score** for this instance.
- When the game completes, `completeGame` ranks teams by their round points (ties share a position) and adds championship points `[10, 7, 5, 3, 2, 1]` in championship mode.
- Host deductions during a game reduce native round points; a team can finish with negative round points.
- `skip`/unscored paths must not award anything.

## 4. Adding a new game

### Option A — a new quiz-style game (no client changes)

1. **Content**: add items with a new `gameType` (e.g. `"movie-madness"`) and `format` matching a reusable format spec, to a pack in `content/` (or import via admin).
2. **Catalog**: add a `GameMeta` entry to `GAME_CATALOG` in `src/shared/gameCatalog.ts` with `contentTypes: ['movie-madness']` and `howToPlay`, `scoring`, `category`, `durationMinutes`, `difficulty`, `physicalLevel`, `icon`, `accent`, `supportsTV`.
3. **Module**: in `src/server/games/index.ts` add
   ```ts
   createChoiceQuizModule({
     id: 'movie-madness',
     meta: meta('movie-madness'),
     contentTypes: ['movie-madness'],
     formatSpecs: [{ id: 'multiple-choice', label: 'Movie Madness', kind: 'choice' }],
   })
   ```
   with the matching meta in `GAME_CATALOG`. `meta(id)` looks the catalog entry up and throws at startup if missing.
4. **Tests**: add a fixture to `tests/games.test.ts` (or rely on the generic checks) and run `npm test`; `assertCatalogMatchesRegistry` plus the catalog test will fail if content or meta is missing.
5. Gameplay, controller controls, TV screen, config sheet and Smart Night eligibility now work automatically.

### Option B — a new interaction model (new `kind`)

1. Define `MyView` / `MyControllerView` in `src/shared/types.ts`, add to `PublicGameView` / `ControllerGameView`, and add fields to `GameViewKind`.
2. Implement the module (follow an existing one of similar shape; `helpers.ts` has `readInt`, `readStringArray`, `defaultContentFilter`, normalisation helpers).
3. Register it in `src/server/games/index.ts`.
4. Controller: add a component in `src/client/host/GamePlay.tsx` and a branch in its `view.kind` switch (use `run({type:'…'})` for actions; the `HostTimer` bar is shared).
5. TV: add a component in `src/client/display/DisplayViews.tsx` and a branch in `GameTv`. Use `TvTimer` for countdowns, `TvChip`/`TeamChip`, and footer ticker is automatic.
6. Config: add defaults in `src/client/host/Library.tsx` (`buildDefaultConfig`) and any extra controls in `GameConfigSheet`.
7. Privacy: extend `tests/privacy.test.ts` with an assertion that your new public view never contains the secret before the reveal phase.

### Checklist before calling a game "playable"

- [ ] `defaultConfig` and `planConfig` produce sensible rounds/timers from session settings.
- [ ] `start` validates requirements (teams, players, content) with clear `GameError` messages.
- [ ] Every action validates `phase` first; duplicate/invalid actions throw clear messages.
- [ ] `publicView` is an allowlist; secrets appear only after the intended phase (and never in `result` before the host reveals).
- [ ] Timer expiry (`onTimerExpired`) moves the game forward and awards nothing twice.
- [ ] `next` on the last turn calls `rt.completeGame()`.
- [ ] Content items pass `npm run validate:content`; explanations exist for factual answers.
- [ ] `meta` describes how to play, scoring, player counts, duration, TV support, physical level honestly.
- [ ] `npm run typecheck`, `npm test` pass; optional browser pass on the controller and TV screens.

## 5. Content authoring

Content lives in `content/*.json` as `{ "pack", "version", "items": [...] }`. The item schema is documented in [SCHEMA.md §3](SCHEMA.md).

```bash
npm run validate:content      # per-pack and per-game counts; non-zero exit on any invalid item
```

Current packs (4,363 items total: 4,120 general + 243 child items, checked by `npm run validate:content`):

| Pack | Items | Breakdown |
| --- | --- | --- |
| `quiz.json` | 341 | Original Quiz Night (165 multiple choice, 88 true/false, 27 Who Am I, 26 Higher or Lower, 35 Closest Answer) |
| `quiz-expand-a.json` | 265 | +170 multiple choice (35 hard), +95 true/false |
| `quiz-expand-b.json` | 95 | +30 Who Am I, +28 Higher or Lower, +37 Closest Answer |
| `charades.json` | 510 | Original Reverse Charades 210, Sound Effects 120, Human Sculptures 100, Telephone 80 |
| `charades-reverse-expand.json` | 220 | +220 Reverse Charades |
| `charades-more-expand.json` | 330 | +130 Sound Effects, +110 Human Sculptures, +90 Telephone |
| `christmas.json` | 72 | Random Christmas prompts for Christmas Charades |
| `christmas-quiz.json` | 72 | Festive multiple-choice questions for Christmas Quiz |
| `wordplay.json` | 200 | Original Blankety Blank statements |
| `wordplay-expand.json` | 210 | +210 Blankety Blank statements |
| `quickfire.json` | 292 | Original 5 Second Challenge 140, Categories 152 |
| `quickfire-expand.json` | 466 | +198 5 Second Challenge, +268 Categories |
| `puzzles.json` | 499 | Original Odd One Out 109, Emoji Decoder 100, Guess the Year 82, Fact or Fiction 124, Higher or Lower 84 |
| `puzzles-expand-a.json` | 220 | +115 Odd One Out, +105 Emoji Decoder |
| `puzzles-expand-b.json` | 328 | +86 Guess the Year, +142 Fact or Fiction, +100 Higher or Lower |
| `child-5-7.json` | 81 | Child pack for ages 5–7 (all 13 content pools, tagged `ageGroups: ["5-7"]`) |
| `child-8-10.json` | 81 | Child pack for ages 8–10 (all 13 content pools, tagged `ageGroups: ["8-10"]`) |
| `child-11-13.json` | 81 | Child pack for ages 11–13 (all 13 content pools, tagged `ageGroups: ["11-13"]`) |

Final Showdown items are derived at runtime from hard Quiz Night multiple-choice questions (including the hard child questions); they are not duplicated in the packs.

Child packs use `ageGroups` on every item. The session uses the youngest child player's age group for all games: the picker prefers items tagged for that band and falls back to general family-friendly items only when the requested game, format or category has no matching child items. In an adult-only session, items with `ageGroups` are never used.

Guidelines used for the bundled packs:

- British English; one unambiguous correct answer; explanations for every factual answer.
- Original questions/prompts written for this project; no copied quiz-bank or branded content.
- Blankety Blank items are plain fill-in statements — **no invented percentages**. Verified survey data is a separate structure requiring a real `source`; none is bundled, so the Verified mode shows 0 available until you import sourced data through the admin API.
- Each item has an `id` unique across packs, a `category`, `difficulty`, and `tags`. Family-friendly is the default; `familyFriendly: false` / `ageRating` can mark older content and are filtered when the session's *Family-friendly content* setting is on.

### Adding content through the admin API/web page

See [DEPLOYMENT.md §6](DEPLOYMENT.md#6-content-administration). Imported items and overrides live in SQLite, are merged over the packs at startup and immediately after import, and never require a rebuild.
