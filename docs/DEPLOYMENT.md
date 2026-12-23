# Deployment

## 1. Build and run

Requirements: Node.js 22.5+ (Node 24 recommended; the code uses the built-in `node:sqlite` module).

```bash
npm ci
npm run build          # typecheck + Vite production build into dist/
NODE_ENV=production npm start
```

`npm start` runs `tsx src/server/index.ts`, which serves:

- the built web app from `dist/` (SPA fallback to `index.html`, `/api` and `/ws` excluded from the fallback),
- REST API under `/api`,
- WebSocket endpoint at `/ws`,
- the content admin API if `ADMIN_KEY` is set.

The service worker (`/sw.js`) is registered only in the production build. It caches the app shell and fingerprinted assets, never `/api` or `/ws`.

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `GAME_NIGHT_PORT` | `8790` | API/WS/web port. Wins over `PORT` when both are set. |
| `PORT` | — | Honoured when `GAME_NIGHT_PORT` is unset (common on cloud hosts). |
| `HOST` | `127.0.0.1` | Bind address. Set `0.0.0.0` inside a container or when exposing directly. |
| `GAME_NIGHT_DB` | `data/game-night.db` | SQLite database file. Created automatically (directory included). On Render with a persistent disk, set this to `/var/data/game-night.db`. |
| `GAME_NIGHT_PERSISTENT` | inferred (`true` unless `:memory:`) | Set to `false` on an ephemeral host so `/api/health` and the app show a storage warning. Set to `true` when a persistent disk is attached. |
| `CONTENT_DIR` | `content` next to the working directory | Folder of `*.json` content packs loaded at startup. |
| `ADMIN_KEY` | unset (admin API disabled) | Shared secret for `/api/admin/*`; send as `x-admin-key` header or `?key=`. Use a long random value; never commit it. |
| `GAME_NIGHT_WEB_PORT` | `5183` | Dev-only: Vite port (`npm run dev`). |
| `NODE_ENV` | — | `production` in `npm start` (serves `dist/`). |

Local dev defaults: web **http://127.0.0.1:5183**, server **http://127.0.0.1:8790** (the dev web app proxies `/api` and `/ws` to the server). These ports are intentionally non-standard so they do not clash with other projects running on 8787/5173.

## 2. Reverse proxy and TLS

Mobile browsers and many TV browsers restrict features on plain HTTP origins other than localhost (clipboard, install prompts, some audio behaviour), and phones on Wi-Fi need a reachable address. Put Game Night behind a TLS-terminating reverse proxy.

**Caddy (simplest, automatic TLS):**

```caddyfile
game-night.example.com {
    reverse_proxy 127.0.0.1:8790
}
```

Caddy proxies WebSocket upgrades automatically.

**nginx:**

```nginx
server {
    listen 443 ssl http2;
    server_name game-night.example.com;
    # ssl_certificate / ssl_certificate_key ...
    client_max_body_size 3m;

    location /ws {
        proxy_pass http://127.0.0.1:8790;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 3600s;
    }
    location / {
        proxy_pass http://127.0.0.1:8790;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

The browser clients choose `ws://` or `wss://` from `location.protocol`, so no extra configuration is needed behind TLS. With a proxy, keep the Node process bound to `127.0.0.1` (`HOST=127.0.0.1`, the default) and expose only the proxy.

Example `systemd` unit (adjust paths/user):

```ini
[Unit]
Description=Game Night
After=network.target

[Service]
WorkingDirectory=/opt/game-night
ExecStart=/usr/bin/npm start
Environment=NODE_ENV=production
Environment=GAME_NIGHT_PORT=8790
Environment=GAME_NIGHT_DB=/var/lib/game-night/game-night.db
Environment=ADMIN_KEY=replace-with-a-long-random-key
Restart=on-failure
User=gamenight

[Install]
WantedBy=multi-user.target
```

## 3. Data, backup and scaling

- All state is in one SQLite file (`GAME_NIGHT_DB`) in WAL mode. Back up by copying the `.db` file while stopped, or use `sqlite3 game-night.db ".backup 'backup.db'"` (or `VACUUM INTO`) online.
- On startup every persisted session is loaded and its timer is re-armed from the stored absolute deadline. A session interrupted by a restart continues where it left off; measures that came due while the server was down expire on load.
- Run **one** Node process per database. There is no multi-instance WebSocket fan-out. For a bigger deployment, put sticky sessions in front of multiple instances with a shared PostgreSQL store, or keep one process (a single Node process comfortably handles many living-room sessions).
- Session documents grow with the score history and used-content ids; this is small (kilobytes per session). Inactive sessions (no changes for 24 hours) are removed automatically at startup and hourly, including their teams, players, scores, devices and events.

### Render auto-deploy after CI checks

The live Render service (`homefun-game-night`) deploys only after the GitHub Actions CI workflow passes on `main`.

- `.github/workflows/ci.yml` runs on each push to `main`. It installs dependencies, validates content, builds the app and runs the tests.
- `render.yaml` sets `autoDeployTrigger: checksPass` for the service.
- In the Render Dashboard, open the service and go to **Settings → Build & Deploy → Auto-Deploy**. Select **After CI Checks Pass** and save.
- If the service is managed by a Blueprint, make sure Blueprint **Auto Sync** is on, or click **Manual sync**, so Render applies `autoDeployTrigger: checksPass` from `render.yaml`.
- No GitHub secret or deploy hook is needed. If CI fails, Render does not deploy and the previous live version stays online.

After a push, check that the GitHub Actions run passes, then confirm that `GET /api/health` reports the new `commit` SHA.

### Render storage

Render's free web instance has ephemeral storage and sleeps when idle. The Blueprint sets `GAME_NIGHT_PERSISTENT=false`, so `/api/health` reports `persistentStorage: false` and the app shows a "Demo storage" warning before a game starts. A restart, redeploy or sleep still wipes sessions, scores and recovery codes on the free plan.

To keep a game night on Render, use a paid instance with a persistent disk:

1. Add a disk mounted at `/var/data` (size 1 GB is plenty).
2. Set `GAME_NIGHT_DB=/var/data/game-night.db`.
3. Set `GAME_NIGHT_PERSISTENT=true`.
4. Redeploy and check `GET /api/health` returns `"persistentStorage": true`.

A rendered `render.yaml` can include:

```yaml
disk:
  name: game-night-data
  mountPath: /var/data
  sizeGB: 1
```

For a multi-instance or managed setup, move the small `Store` interface to PostgreSQL instead.

## 4. Security checklist for production

- Set `ADMIN_KEY` only if you need content administration; leave it unset otherwise (the API returns 403 for every admin call when unset).
- Serve over HTTPS/WSS; do not expose the dev server to the internet.
- Treat the controller phone as the host: the controller key is in its browser `localStorage`. Use the recovery code flow to move control, and clear browser data on a lost phone.
- Session codes are 6 characters and pair codes are 4 digits — they are pairing conveniences, not admin passwords. The host key, recovery code and device tokens are the real secrets (random, hashed at rest).
- The service worker never caches API or WebSocket traffic.
- Request bodies are limited to 2 MB (REST) and WebSocket frames to 64 KB. In-memory rate limits cover session create (30 per 10 min per IP), join (100 per 10 min), recover (30 per 10 min) and leave (100 per min). WebSocket pairing attempts are still limited only by payload size and validation.
- Content imported through the admin API is validated structurally, but the admin key holder is trusted for factual accuracy. Review drafts before import.

## 5. Casting to a television — what works and what does not

### 5.1 Companion browser display (primary, works today)

Any device with a modern browser can be the TV: a smart TV browser, Amazon Fire TV Silk, Android TV browser, Xbox/PlayStation browser, Apple TV (no browser — use AirPlay or an HDMI-connected device), a laptop/Chromebook via HDMI, or a TV stick running a browser.

1. On the TV's browser open `https://<your-host>/display` (or scan the QR code shown on the host phone with the TV's camera remote, where supported), or type the short link `https://<your-host>/d/<CODE>/<PAIR>`.
2. Enter the 6-character session code and 4-digit pair code (or open the QR/short link, which contains both).
3. The TV connects over WebSocket, receives a display token in `sessionStorage`, and shows the show. Refreshing or a brief network drop reconnects automatically and restores the current public state.

Why this is the recommended method: the TV browser is an **independent client** that only ever receives the public projection. Nothing on the TV can show host secrets, even if someone casts or mirrors by mistake.

**Casting or mirroring from a phone without spoilers:** in the host panel tap 📺 (or use the card in the lobby / setup TV step) and press **Open TV-safe screen**. This opens the same public-only display (`/d/<CODE>/<PAIR>`) in a new browser tab. Then cast or mirror that tab (Android Chrome: ⋮ → Cast → Cast tab; iPhone: Screen Mirroring / AirPlay) or connect the phone to the TV by HDMI. The host controls stay on the host screen, so answers never appear on the TV. Tap the ⛶ button in the TV-safe screen for fullscreen.

### 5.2 Google Cast — investigation only (not implemented)

No Cast sender or receiver is included. A proper implementation needs:

- A **sender** (Chrome/Android): the Cast SDK + a registered Cast app ID from the Google Cast SDK Developer Console, plus `chrome.cast.requestSession` and a media/namespace channel.
- A **receiver**: a web page hosted on an HTTPS origin registered with the Cast console, including the Cast receiver framework, with `window.cast.framework.CastReceiverContext` and a custom namespace for state sync. The receiver would be another public-display client authenticating with the session + pair code (or a signed token) so it stays secret-free.
- Discovery uses mDNS/_googlecast._tcp; plain browsers and iOS Safari cannot send Cast sessions without the SDK.

This was not built or tested because it requires external Cast developer registration and physical Cast hardware, which this environment does not have. The protocol needed by a receiver (display pairing + public snapshot + reconnect) already exists, so a receiver page can be layered on without backend changes.

**Important caveat:** casting the *host screen itself* (Chrome "Cast tab" on the `/host` tab, Android "Smart View", iOS "Screen Mirroring" on the host screen) is not a substitute. It mirrors the controller, which can display hidden answers and private prompts. Instead, open the **TV-safe screen** (see 5.1) and cast or mirror that tab.

### 5.3 AirPlay — practical guidance (no dedicated app)

- **Screen mirroring (iPhone → Apple TV)**: open the **TV-safe screen** first (host panel → 📺 → Open TV-safe screen), switch to that tab, then turn on Screen Mirroring. The mirrored tab only contains public game information. Mirroring the host screen itself exposes secrets. If you mirror the host screen anyway, stay in the host-only flow and never open a private prompt while mirrored.
- **Media AirPlay** only sends audio/video streams; it cannot drive an interactive display, so it is not applicable.
- **Independent display on Apple TV**: Apple TV has no web browser. Practical options are (a) open `/display` in Safari on an iPad/Mac and AirPlay-mirror *that* device to the Apple TV (the mirrored screen only ever shows public information, so mirroring is safe), or (b) connect a laptop via HDMI.
- A native tvOS receiver app was not built or tested.

The internal player prompt on the host phone is always protected by the pass-and-play confirmation regardless of how the TV is displayed; mirroring only becomes risky when it exposes the host phone's *host* screen or private overlay.

## 6. Content administration

Enable with `ADMIN_KEY`. All endpoints return 403 when unset or when the key is wrong. Use header `x-admin-key: <key>`.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/admin/content` | `{ items, overrides, stats }` — everything currently loaded |
| `POST /api/admin/content/validate` | Body `{ items: [...] }` → `{ acceptedCount, accepted, rejected[] }`; no writes |
| `POST /api/admin/content/import` | Same body plus `commit: true` → saves accepted items to SQLite and reloads the live library; returns accepted and itemised rejected issues |
| `POST /api/admin/content/item` | `{ item, commit }` — validate/upsert a single item |
| `POST /api/admin/content/override` | `{ id, deactivated?, flagged?, note? }` — hide or flag a bad item without editing the pack |
| `GET /api/admin/content/export` | `{ pack, version, items }` JSON download of everything loaded |

The `/admin` page provides the same workflow for a person: paste JSON (a single item, an array, or a pack `{items: [...]}`), **Check** without saving, **Validate & Import**, **Export all**, and live per-game stats. It is not linked from player or display screens and the API is disabled by default.

Validation on import (`validateContentItems`) checks required fields, choice uniqueness, that multiple-choice answers are among the choices, true/false answers, Who Am I clue counts, closest-answer numeric values, survey provenance, format-specific explanations for factual pools, duplicate ids and duplicate prompts. Rejected items are never saved and each issue names the item and field.

### Suggested content workflow (including AI drafts)

1. Draft items in a JSON file using the schema in [SCHEMA.md §3](SCHEMA.md), in small batches per game type.
2. Run `npm run validate:content` locally if the items are in `content/`, or paste them into `/admin` → *Check*.
3. **Human review** is required for factual items: verify answers, remove ambiguity, add explanations in British English, check family suitability. AI-drafted facts must not go live unchecked — the admin API validates *structure*, not truth.
4. Import with commit; items are instantly live (no rebuild), stored in `content_admin_items`.
5. If an item turns out to be wrong later, `override { deactivated: true }` hides it everywhere without touching the packs.

There is no AI generation endpoint in the app and no API keys are handled client-side; Game Night needs no AI service at runtime.

## 7. Post-deploy smoke check

```bash
curl -s https://game-night.example.com/api/health          # {"ok":true,"name":"Game Night",...}
curl -s https://game-night.example.com/api/games | head -c 400
```

Then open the site in a browser, create a Quick Play session, open the display link in a second tab, and check both connect.
