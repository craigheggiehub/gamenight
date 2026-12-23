# Known limitations

This project aims to report only what is real. Below is what is missing, partial or unverified, grouped by area.

## Casting and TVs

- **Google Cast and AirPlay receiver apps are not implemented.** The TV browser companion display (`/display`) is the supported method. No Cast sender/receiver SDK code exists and no Cast hardware was tested. See [DEPLOYMENT.md §5](DEPLOYMENT.md#5-casting-to-a-television--what-works-and-what-does-not) for what a proper Cast integration needs.
- **Screen mirroring of the host screen is not a secure display.** It mirrors host controls, answers and private prompts. The supported workaround is the **Open TV-safe screen** button: it opens the public-only display (`/d/<CODE>/<PAIR>`) in a new tab, and casting or mirroring *that tab* is safe because the server never sends it secrets. This workflow was checked in desktop Chromium (the tab loads the public display); casting to real Cast/AirPlay hardware was not tested.
- **No native Cast/AirPlay sender.** Casting relies on the browser/OS "Cast tab" or screen-mirroring feature applied to the TV-safe tab, not a built-in Cast button.
- **No real TV hardware, smart-TV browsers, Fire TV, Apple TV, or TV browsers were tested.** The display was exercised in a desktop Chromium tab resized to roughly 16:10 at ~920×660. Layout is designed for 1080p and scales with viewport height, but device-specific browser quirks on TV platforms are unverified.
- Apple TV has no browser; use a mirrored public-only device (iPad/Mac showing `/display`) or HDMI.

## Testing and verification

- **Only one committed browser smoke test.** `e2e/mobile-setup.e2e.ts` covers phone setup, the recovery code, choosing a game, the dialog menu fitting on screen and starting a game. Other UI flows were smoke-tested manually (see [TESTING.md](TESTING.md)); game rules, privacy, timers, scoring, WebSockets and a six-game acceptance night are covered by 85 automated tests. Most games were not clicked through in a browser; they are verified at the engine/WS level.
- **No physical phone testing** (iOS Safari, Android Chrome); the mobile layout was checked at a 390×844 viewport in Chromium. Vibration/haptics are not implemented (buttons give visual/touch feedback only).
- **No screen-reader or automated accessibility audit (axe/WAVE).** ARIA labels, focus styles, reduced motion, high contrast and text-size settings are implemented but not independently audited against WCAG 2.2 AA.
- **No load, multi-session stress or long-duration soak test.** Timers are tested with fake timers; behaviour over a multi-hour night on real devices is unverified.
- **Service worker and PWA installability** were built (`public/sw.js`, manifest) but not exercised in a production build in this environment.
- **Audio and show clips were checked in desktop Chromium only**: the Web Audio context and sound triggers were inspected, and the winner and wooden spoon clips were seen playing full-screen on the TV preview with captions and Skip; the show-opener clip was checked from rendered frames. Sound was not listened to on TV speakers or physical phones, and browsers block audio until the first tap on a page (the TV shows a "Tap for background music & timer sounds" button until then). The clips are silent H.264 MP4 files: browsers without H.264 support will skip them (the app continues without them), and they were not tested on a physical TV, Safari or Firefox. Flashing lights, bulbs and clips are turned off by the Reduced motion setting (app or system).

## Content

- **Content volume is 4,363 items** (4,120 general + 243 child items), up from 517 and 1,842. Every type is at least doubled. Coverage per type: Quiz Night 755 (350 multiple choice including 49 hard, 195 true/false, 66 Who Am I, 63 Higher or Lower, 81 Closest Answer), Christmas Quiz 72, Reverse Charades 454, Christmas Charades 72, Sound Effects 268, Human Sculptures 225, Telephone 188, Blankety Blank 425, 5 Second Challenge 356, Categories 438, Odd One Out 236, Emoji Decoder 217, Guess the Year 180, Fact or Fiction 281, Higher or Lower 196. The three child packs add 81 items each (5–7, 8–10, 11–13) across the 13 core pools. Final Showdown draws on the hard quiz multiple-choice items (49 hard questions).
- **No picture rounds, audio rounds, logo challenge, name-that-tune or licensed-media rounds.** The schema has an optional `media` field, but no client rendering or licensed assets exist.
- **Blankety Blank Verified mode has no bundled survey data** (so the mode shows 0 available and explains why). It requires importing items with a real `source` via the admin API; engine behaviour is covered by a fixture test only.
- **AI content generation is not implemented as a feature.** Drafts must be brought in as JSON via the admin page/API where a human validates structure and facts. There is no factual-verification service.
- **No separate content duplicate detector beyond exact id/prompt checks** within a validated batch; repetitive or near-duplicate questions across packs are not automatically detected.
- Content quality: questions were authored for this project and validated structurally (format, answer in choices, explanations, duplicates) and pass scripted playthrough tests, but there has not been an independent human fact-check of every one of the 3,976 items. The expansion batches were written in bulk and checked for structure, format, duplicate prompts and explanations, not independently fact-checked; some generated prompts and facts may need pruning or correction.

## Games not built

The library contains 16 registered, playable games. The following ideas from the brief are **not** implemented (backlog): Heads Up, Pictionary, Would You Rather?, Two Truths and a Lie, Password, Taboo-style challenge, Finish the Lyric, Movie Madness (as separate game), Name That Tune, Trivia Ladder, Memory Mayhem, Number Challenge (covered partly by Closest Answer), Logo Challenge, Word Association, Alphabet Challenge, Story Builder, The Impostor, Secret Word, Hot Potato, Rapid Fire, Family Feud-style (Blankety covers similar ground), The Price Is Right-style, Debate Battle, Don't Laugh, One Word Story, Forbidden Letter, Mystery Object, Rank It, Complete the Sequence, Guess the Sound, Charades Roulette, Team Challenge, The Final Countdown. Who Am I?, Higher or Lower, Guess the Year, Odd One Out, Emoji Decoder, Fact or Fiction, 5 Second Challenge, Categories and Final Showdown are included.

## Interaction limitations

- **Pass-and-play has a physical limit**: one phone cannot prevent a neighbour from reading the screen. The confirm/hide/background-hide steps reduce accidents; joined player phones (`/join`) are the stronger option for private prompts, and the host can still use the phone-only flow.
- **One pass-and-play overlay handles all private reveals.** For Telephone Charades, the prompt opens on the controller phone targeted at the first player; a player device logged in as that player also receives it. Charades prompts target the acting team (team-wide), so any player phone on that team would also receive the team prompt; there is no per-seat hand-off confirmation on player phones beyond tap-to-reveal.
- **Host-only mode / shared-screen mode**: playing without a TV is supported by simply not pairing a display and reading questions aloud; there is no dedicated "turn the phone towards the room" public-screen mode on the controller (the TV display route is separate). On a single phone you can still open `/display` in a second browser tab.
- **Team rotation settings**: `rotate` and `random` per-cycle are implemented; a fixed manual turn order editor is not.
- **Aborting a game** keeps native points already awarded but gives no championship points and cancels nothing else; the Smart Night playlist remains and can be continued from the game-complete screen only — if you abort from an active turn, the lobby has no "resume playlist" banner (starting Smart Night again rebuilds it).
- **Ending a session** clears the current game and plan and crowns the champion; reopening restores `ready` status but not the interrupted game.

## Platform / architecture

- **SQLite, not PostgreSQL.** The engine is storage-agnostic and `Store` is small, but there is no PostgreSQL implementation yet. Single Node process per database; no horizontal scaling or shared WebSocket fan-out.
- **Render free hosting loses data on restart.** The live demo (`https://homefun-game-night.onrender.com`) uses Render's free plan with no persistent disk and reports `GAME_NIGHT_PERSISTENT=false`. The Home and Setup pages now show a "Demo storage" warning. A restart, redeploy or idle sleep still wipes sessions, scores and recovery keys. Use a paid instance with a persistent disk (steps in [DEPLOYMENT.md](DEPLOYMENT.md)) or a managed database for a night that must survive restarts.
- **Full-snapshot broadcasts** on every action instead of deltas: simple and self-healing, slightly more bandwidth on very large sessions (not measured as a problem).
- **No accounts, profiles, chat or spectator features.** Session codes are the only lookup; sessions with no changes for 24 hours are removed automatically.
- **Rate limiting is basic and in memory.** Session create, join, recover and leave have per-IP limits. WebSocket pairing attempts, failed admin keys and other endpoints have no rate limiter, and limits reset on restart; suitable for a home/party deployment behind a proxy, not for hostile internet exposure without additional hardening.
- **Host has no PIN lock on the host panel.** Anyone holding the unlocked host phone or a copy of its `localStorage` controller key is the host. The recovery flow rotates the key so a lost phone can be locked out.
- **Player devices** can only view the scoreboard, their team and private prompts; they cannot buzz in, submit answers or see questions — the host phone remains the input device during games. The former "All Playing" setting is labelled **TV + scoreboard** to match what joined phones actually do. Players get points through the host: automatic game scoring, or the host's Points panel (give/take points and tap a team tile). Manual awards add native points, not championship points; in the default Championship scoring mode, switch to Native points in Night → Gameplay to rank the night by manual awards.
- **The host has no undo for a whole game**; scoring undo removes only the last manual score event, and game results must be reversed with the score panel if a mistake is made.
- **Admin console** supports validate/import/export/stats, sample loading, and a content review list with search, Flag/Unflag and Hide/Restore buttons. It has no per-item edit form and cannot flag from the player/host screens; a host report button is not implemented yet.
