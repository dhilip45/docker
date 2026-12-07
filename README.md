# DockerBuild Manager

Self-hosted Docker build and image push manager.

```
.
├── client/               React + Tailwind UI served by nginx   (port from CLIENT_PORT)
├── server/               Node.js + Express API                 (port from SERVER_PORT)
├── docker-compose.yaml   client + server + MySQL
├── .env.example          every setting, documented (copy to .env)
└── run.sh                one-command start
```

## Look and feel
The UI follows the KubeLens reference design: full-width top bar above a resizable sidebar on a gray canvas, white bordered cards with 12px radius, tinted outline badges, page headers with a description, Inter font, and light and dark themes. Colours are CSS variables (HSL) in `client/src/index.css`, mapped to Tailwind in `client/tailwind.config.js`; shared components live in `client/src/ui.jsx`. No extra dependencies were added.

## Deploy on a server (3 steps)

Requirements: Docker + Docker Compose, git.

```bash
git clone <your-repo-url> docker-build && cd docker-build
bash run.sh
```

Open **http://SERVER-IP:3000**. (Killercoda: menu top-right > Traffic / Ports > 3000 > Access.)

`run.sh` creates `.env` with random secrets, rebuilds, starts everything and waits for the API.
Without the script, the equivalent is:

```bash
cp .env.example .env
docker compose down && docker compose up -d --build     # docker-compose on older installs
```

## Environment variables

Every setting is read from the environment. **There are no built-in defaults**: if a required value is missing, `run.sh`, `docker compose` and the server stop and name it. Copy `.env.example` to `.env` (`run.sh` does this and generates the secrets) and edit it. Two optional files exist for running without Docker: `server/.env.example` and `client/.env.example`.

**MySQL connection:** set either `DB_URL` **or** the five `DB_*` values. `DB_URL` wins if both are present.

| Variable | Used by | Notes |
|---|---|---|
| `DB_URL` | server | `mysql://user:password@host:3306/database` (URL-encode special characters; quote the value in `.env`) |
| `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` | server, bundled MySQL | used when `DB_URL` is empty; they also create the bundled container's account |
| `DB_SSL`, `DB_CONNECTION_LIMIT` | server | optional: TLS to MySQL, pool size |
| `ENABLE_MYSQL`, `COMPOSE_PROFILES` | server, compose | storage flag (see below) |
| `MYSQL_ROOT_PASSWORD` | bundled MySQL | only for the container |
| `CREDENTIAL_KEY` | server | 64 hex characters (`openssl rand -hex 32`) |
| `API_TOKEN` | server | optional: empty means no login |
| `CLIENT_PORT`, `SERVER_PORT`, `SERVER_HOST`, `CORS_ORIGIN` | all | ports and network |
| `DOCKER_PATH`, `WORKSPACE_DIR`, `MAX_CONCURRENT_BUILDS`, `KEEP_WORKSPACE`, `ALLOW_PRE_COMMANDS`, `DEFAULT_BRANCH`, `DEFAULT_TAG`, `LOG_LEVEL` | server | build and logging settings |
| `VITE_API_URL` | client | API base URL including `/api`, e.g. `/api` (same origin via nginx). Embedded at build time, so changing it needs a rebuild (`run.sh` does that). |
| `API_PROXY_TARGET`, `CLIENT_PORT` | client dev server | only for `npm run dev` |

With `ENABLE_MYSQL=false` the database values are not used, but `.env` still lists them because `docker compose` checks every variable it interpolates.

If the client is built without `VITE_API_URL`, the page shows a "Configuration error" message instead of starting.

## Storage feature flag (MySQL on / off)

MySQL is optional. Set it in `.env`, then run `bash run.sh`:

```
ENABLE_MYSQL=true      # everything (builds, credentials, connections, settings) is saved in MySQL
ENABLE_MYSQL=false     # no database container; data lives in server memory for the session
```

- `true`: `run.sh` starts the `mysql` container (compose profile `mysql`) and the server saves all data there. Data survives restarts.
- `false`: no MySQL container is started. Everything is kept in the server process and is **lost when the server restarts**. Good for quick trials. Saved registry credentials and SSH keys are still encrypted in memory.
- The header shows which mode is active (`MySQL` or `Session storage`), and Settings / Configuration explain it.
- Without `run.sh`, set `COMPOSE_PROFILES=mysql` together with `ENABLE_MYSQL=true` (leave it empty when `false`).

## Server logs

The server prints one line per event and nothing else at startup:

```
[section] [module] [level] [action] message
[app] [server] [INFO] [listen] http://0.0.0.0:5000
[storage] [mysql] [INFO] [ready] MySQL mysql:3306/dockerbuild
[ci] [builds] [INFO] [done] #4 web:1.2.0 built in 38s
[cd] [connections] [WARN] [test] ubuntu@10.0.0.5:22 auth_failed in 412ms
```

Sections: `app`, `storage`, `http`, `ci`, `cd`. API writes (POST/PUT/DELETE) are logged at `INFO`, reads at `DEBUG`. Set `LOG_LEVEL=debug|info|warn|error` (default `info`). Secrets and build output are never written to this log; build output streams to the UI.

## UI notes

- **Dropdowns** are themed components (not the browser's native popup): keyboard navigation, type-ahead, and they follow light/dark. History uses a themed date picker.
- **Loading** uses shimmer skeletons shaped like the real content, a thin progress bar at the top while the server is busy, and a stale-while-revalidate cache so revisiting a page shows data instantly. Hovering a sidebar item warms its data.
- **Start-up** shows an animated screen that reaches the server, prepares storage and checks Docker. If the server drops later, a banner reconnects automatically and a toast says when it is back.
- **Connections** show an animated link between the app and the server while a test runs (resolve, SSH, host key, sign-in, Docker check).
- **Toasts** have titles, a countdown bar that pauses on hover, and loading toasts that turn into success or error results.

## Change the ports

Edit `.env` (the only place), then run `bash run.sh` again:

```
CLIENT_PORT=3000
SERVER_PORT=5000
```

## Push this project to Git

```bash
git init && git add . && git commit -m "DockerBuild Manager"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```
`.env` is git-ignored, so secrets never get pushed.

## Update after a code change

```bash
git pull && bash run.sh
```

## Using the app
**CI Pipeline / Create Pipeline**

1. Open **CI > CI Pipeline** and click **Add Pipeline** (or **New build**).
2. Paste the Git URL. Below the box you see the connection status (`Connected · 3 branches · 3 Dockerfiles found`).
3. **Branch** becomes a dropdown with the repository's real branches.
4. **Source configuration** shows one button per folder that contains a Dockerfile (e.g. `web-server`, `app-server`). Click one: the Dockerfile path, build context and image name are filled in for you.
5. **Pre-command** (optional): commands run in the repository root after the clone and before `docker build`, one per line, e.g. `cp .env.example .env`. Detected `.env.example` files appear as one-click suggestions. If a command fails the build stops.
6. **Build image** (for an immediate build) or **Save Pipeline** / **Save & Run**. Building never pushes; pushing is a separate step.

Private repository: choose **Personal access token (HTTPS)** and paste a token (kept in memory only).


## Commands
```bash
docker compose ps                  # status
docker compose logs -f server      # API logs
docker compose down                # stop, keep data
docker compose down -v             # stop and wipe database + workspaces
curl localhost:5000/api/health     # API check
```

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| UI shows 502 / "backend unreachable" | server not running: `docker compose logs --tail=40 server` |
| `KeyError: 'ContainerConfig'` | old docker-compose 1.x bug: `docker-compose down`, then `up -d --build` (`run.sh` does this) |
| `Access denied` for MySQL in logs | old DB volume with another password: `docker compose down -v`, then `bash run.sh` |
| Build log: `unknown flag: --progress` | Docker CLI without buildx (fixed: image installs `docker-cli-buildx`); rebuild with `bash run.sh` |
| Build log: `COPY ...: not found` | the build context does not contain the files the Dockerfile copies; check the `Build context ... has N item(s)` log line and set the right context folder |
| `pre-command failed (exit N)` | the command returned an error; the line above it in the log shows why (e.g. `.env.example` not in the repo root, so use the suggested path) |
| `port is already allocated` | change `CLIENT_PORT` / `SERVER_PORT` in `.env` |
| `Cannot connect to the Docker daemon` in builds | the server needs `/var/run/docker.sock` (set in compose) |

## Security note
Pre-commands run shell commands inside the server container (with a clean environment, so they cannot read the database password or `CREDENTIAL_KEY`). Anyone who can open the UI can run them, so set `API_TOKEN`, or set `ALLOW_PRE_COMMANDS=false` in `.env` to switch the box off.

The server mounts `/var/run/docker.sock`, which gives it full control of the host's Docker. Fine for labs and trusted networks; set `API_TOKEN` in `.env` and put it behind a firewall/VPN before exposing it publicly.

## Sidebar structure

- **Dashboard** (global: CI + CD overview, recent builds/deployments, server status, latest activity)
- **CI (Continuous Integration):** CI Dashboard, CI Pipeline, Build History, Docker Images, Registry Credentials
- **CD (Continuous Deployment):** Connections, Deployments, Deployment History (the last two are placeholders until deploying is implemented)
- **Configuration**, then **Settings** (always last). Drag the sidebar edge to resize (drag far left to collapse to icons; icons get tooltips).

CI and CD expand and collapse independently, and the group containing the current page opens automatically. The current page is kept in the URL hash.

## CD Connections (SSH)

Add servers with **SSH Private Key** (PEM or OpenSSH, optional passphrase) or **Username / Password**.

- **Test Connection** opens a real SSH session from the server container and reports: successful, authentication failed, host unreachable, timeout, host key not verified, or host key verification failed. It also checks whether Docker answers for that user.
- **Save is only possible after a successful test** of the exact same settings (the server enforces this with a one-time, 10-minute test token).
- **Host keys:** the first time a server is seen you must compare and confirm its SHA-256 fingerprint. It is then stored; a changed key is rejected and never trusted automatically. Forgetting a trusted key is an explicit action in the connection's details.
- **Secrets:** private keys, passphrases and passwords are encrypted with AES-256-GCM (`CREDENTIAL_KEY`) and never returned by any API. They are not logged.
- **Docker note:** Docker SSH contexts (`ssh://`) only support key-based authentication. Password connections use DockerBuild Manager's own SSH client and cannot be used as Docker contexts.
- Set `API_TOKEN` before exposing the app: anyone who can open the UI can use saved connections. Use HTTPS on any shared network, since keys and passwords travel to the server when you test or save.

API: `GET/POST /api/connections`, `GET/PUT/DELETE /api/connections/:id`, `POST /api/connections/test` (unsaved or in-progress edit), `POST /api/connections/:id/test`, `GET /api/connections/:id/status[?refresh=1]`, `DELETE /api/connections/:id/host-key`, `GET /api/cd/summary`, `GET /api/activity`. Existing databases are upgraded automatically on start (new tables use `IF NOT EXISTS`).
