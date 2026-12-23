# Database schema

Game Night uses **SQLite** through Node's built-in `node:sqlite` (`DatabaseSync`), in WAL mode. The database file defaults to `data/game-night.db` and can be changed with `GAME_NIGHT_DB`. Tests use `:memory:`.

Two representations live side by side, written in **one transaction** on every save:

1. **`sessions.state_json`** — the complete live session document (the source of truth used for recovery).
2. **Relational mirror tables** — normalised copies of the auditable entities (teams, players, score events, game instances), plus devices and content administration tables.

```
sessions 1──* teams
sessions 1──* players ──0..1 teams (players.team_id)
sessions 1──* score_events *──1 teams
sessions 1──* game_instances
sessions 1──* session_events
sessions 1──* devices
content_admin_items (global)      content_overrides (global)
```

## 1. Tables

### `sessions`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | `ses_…` opaque id |
| `code` | TEXT UNIQUE | 6-character join/pairing code (alphabet without `0 O 1 I`) |
| `name` | TEXT | session display name |
| `status` | TEXT | `setup` · `ready` · `playing` · `ended` |
| `state_json` | TEXT | full serialised `InternalSession` (see §2) |
| `created_at` / `updated_at` | INTEGER | epoch ms |

### `teams`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | `team_…` |
| `session_id` | TEXT | → sessions.id |
| `name` | TEXT | unique within a session (case-insensitive) |
| `color` | TEXT | hex colour |
| `icon` | TEXT | symbol (second identity cue next to colour) |
| `order_index` | INTEGER | display/rotation order |
| `total_score` | INTEGER | native points (non-championship events) |
| `championship_score` | INTEGER | championship/placement points |

### `players`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | `pl_…` |
| `session_id` | TEXT | → sessions.id |
| `name` | TEXT | unique within a session |
| `team_id` | TEXT NULL | → teams.id; NULL = unassigned |

### `score_events` (audit trail; source of truth for scores in the document)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | `se_…` |
| `session_id` | TEXT | |
| `seq` | INTEGER | increasing per session |
| `team_id` | TEXT | |
| `delta` | INTEGER | signed points |
| `kind` | TEXT | `award` · `deduct` · `correction` · `undo` · `championship` |
| `reason` | TEXT | e.g. `Quiz Night: correct answer`, `Host correction` |
| `game_id` | TEXT NULL | game module id |
| `game_instance_id` | TEXT NULL | groups events into round scores |
| `created_at` | INTEGER | |
| `undone` | INTEGER (0/1) | set when reversed by `undo_score` |
| `undo_of` | TEXT NULL | id of the event this undo reverses |

`total_score` on a team is always the sum of that team's events with `kind != 'championship'`; `championship_score` sums `kind = 'championship'`. The engine recomputes both from events on every commit.

### `game_instances`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | `gi_…` |
| `session_id` | TEXT | |
| `game_id` | TEXT | e.g. `quiz-night` |
| `started_at` | INTEGER | |
| `completed_at` | INTEGER NULL | set on completion |
| `result_json` | TEXT NULL | `GameResult` (`placement`, `winnerTeamIds`, `roundPoints`, `championshipPoints`) |

Completed games appear here from `gameHistory`; the in-progress game (if any) is also written with `completed_at = NULL`.

### `session_events` (append-only event log)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | INTEGER PK AUTOINCREMENT | |
| `session_id` | TEXT | |
| `revision` | INTEGER | session revision after the change |
| `type` | TEXT | e.g. `SESSION_CREATED`, `TEAM_ADDED`, `SCORE_AWARDED`, `TIMER_EXPIRED`, `PLAYER_JOINED`… |
| `actor_role` | TEXT | `controller` · `system` · `player` |
| `payload_json` | TEXT | small JSON payload (truncated to 2000 chars) |
| `created_at` | INTEGER | |

### `devices`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | `dev_…` |
| `session_id` | TEXT | |
| `role` | TEXT | `display` · `player` |
| `token_hash` | TEXT | SHA-256 of the display/player token (never the token itself) |
| `player_id` | TEXT NULL | set for player devices |
| `label` | TEXT NULL | display label or player name |
| `created_at` / `last_seen_at` | INTEGER | |

The **controller key** is not in `devices`: only its SHA-256 hash is stored in the session document (`controllerKeyHash`), which lets the hub verify the current controller and detect a rotated (recovered) key. Recovery codes are stored with their expiry in the session document and never in plain text elsewhere.

### `content_admin_items`

| Column | Type |
| --- | --- |
| `id` | TEXT PK (content item id; overrides a bundled item or adds a new one) |
| `data_json` | TEXT (validated `ContentItem`) |
| `updated_at` | INTEGER |

### `content_overrides`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | content item id |
| `deactivated` | INTEGER (0/1) | hidden from all pools |
| `flagged` | INTEGER (0/1) | marked for review (kept in pools) |
| `note` | TEXT NULL | reviewer note |
| `updated_at` | INTEGER | |

## 2. Session document (`sessions.state_json` → `InternalSession`)

```
{
  id, code, pairCode, name, status, format, settings, createdAt, updatedAt, revision,
  controllerKeyHash, recovery: { code, expiresAt } | null,
  teams: [{ id, name, color, icon, playerIds[], active, order, totalScore, championshipScore }],
  players: [{ id, name, teamId }],
  scoreEvents: [ScoreEvent…],                 // full history (controller state exposes last 200)
  gameHistory: [{ instanceId, gameId, gameName, icon, startedAt, completedAt, result }],
  usedContentIds: string[],                   // repetition avoidance across the session
  recentActionIds: string[],                  // bounded idempotency window
  plan: NightPlan | null,                     // Smart Night: title, minutes, stages[], currentStage, startedAt
  champion: { teamIds[], decidedBy } | null,
  privateReveal: { id, target {kind,id}, title, prompt, note, active, createdAt } | null,
  game: GameInstance | null
}
```

`GameInstance`:

```
{
  id, gameId, startedAt, completedAt?, phase, round, totalRounds, activeTeamId?,
  timer: { status: idle|running|paused|expired, durationMs, startedAt?, endsAt?, remainingMs?, label? },
  config: {…},              // normalised by the game module at start
  state: {…},               // module-private state (items, queues, answers, wagers, results…)
  result?: GameResult
}
```

### Mapping to the requested relational entities

The brief listed a fuller relational model. Here is where each concept lives:

| Concept | Where it lives |
| --- | --- |
| Sessions | `sessions` (+ document) |
| Session participants | `players` / `devices` (host = controller key in document) |
| Teams / Players / Team memberships | `teams`, `players.team_id`, `teams[].playerIds` |
| Games (definitions) | code registry + catalog (`src/shared/gameCatalog.ts`), not a DB table |
| Game configurations | normalised `config` on each game instance; session defaults in `settings` |
| Game instances | `game_instances` + `gameHistory` / `game` in document |
| Rounds / Turns | counters and queues inside `game.state` / `round` / `totalRounds` |
| Questions / Content packs | JSON files in `content/` + `content_admin_items` overlay |
| Responses | inside `game.state` (answers, guesses, wagers) while the game runs; results in `game_instances.result_json` and `score_events` |
| Scores / Score events | derived totals + `score_events` |
| Timer events | timer state in document; transitions logged in `session_events` (`TIMER_STARTED`, `TIMER_EXPIRED`, …) |
| Devices / Display connections | `devices` + in-memory hub presence |
| Controller permissions | derived from controller key hash; roles enforced in `RealtimeHub`/`SessionEngine` |
| Session events | `session_events` |

Rounds/turns/responses are deliberately kept inside the game instance document: they are transient game state, always read and written atomically with the instance, and fully recoverable from the document after a restart.

## 3. Content packs (`content/*.json`)

Each pack is `{ "pack": string, "version": string, "items": ContentItem[] }` (a bare array is also accepted). `ContentItem`:

| Field | Required | Notes |
| --- | --- | --- |
| `id` | yes | unique across all packs (prefix by game, e.g. `q-…`, `rc-…`) |
| `gameType` | yes | content pool: `quiz-night`, `christmas-quiz`, `reverse-charades`, `christmas-charades`, `telephone-charades`, `sound-effects-charades`, `human-sculptures`, `blankety-blank`, `five-second-challenge`, `categories`, `odd-one-out`, `emoji-decoder`, `guess-the-year`, `fact-or-fiction`, `higher-or-lower` (Final Showdown is derived) |
| `category` | yes | e.g. Science, Geography, Film and TV |
| `difficulty` | yes | `easy` · `medium` · `hard` |
| `prompt` | yes | the question / statement / acting prompt |
| `format` | quiz-type pools | `multiple-choice`, `true-false`, `who-am-i`, `higher-or-lower`, `closest-answer` |
| `choices` | multiple-choice & higher/lower | ≥ 2 unique strings |
| `correctAnswer` | factual formats | must be one of `choices`; `true`/`false` for true-false |
| `acceptedAnswers` | optional | extra accepted answers for text matching (e.g. survey answers) |
| `clues` | who-am-i | ≥ 2 clues, revealed one at a time |
| `numericAnswer`, `unit` | closest-answer | number + unit shown on the reveal |
| `explanation` | required for factual pools | shown after the reveal, never before |
| `timeLimit`, `tags`, `ageRating`, `familyFriendly`, `ageGroups`, `variation`, `source`, `version`, `licence`, `media` | optional | `familyFriendly` defaults from the item/pool; `ageGroups` (`["5-7"]`, `["8-10"]`, `["11-13"]`) marks child-tailored items; `variation` is shown in Sound Effects rounds |
| `survey` | Blankety verified | `{ answers: [{text, accepted?, percent?, points?}], source, year?, sampleSize? }`; `source` is mandatory and shown on TV with the answers |

Validation rules live in `src/server/content.ts` and run both in `npm run validate:content` and in the admin import endpoints. Duplicate prompts are checked per audience: general (adult) content and each child age group are separate pools.

Players (`Player` in session state) have `kind: "adult" | "child"` (default `"adult"`) and `ageGroup: "5-7" | "8-10" | "11-13" | null` for child players. The game picker uses the youngest child age group in the session to prefer matching `ageGroups` items.
