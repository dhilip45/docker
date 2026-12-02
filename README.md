# DockerBuild Manager

Self-hosted Docker build and image push manager.

```
.
├── client/               React + Tailwind UI served by nginx   (default port 3000)
├── server/               Node.js + Express API                 (default port 5000)
├── docker-compose.yaml   client + server + MySQL
├── .env.example          ports and secrets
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
**Create Build**

1. Paste the Git URL. Below the box you see the connection status (`Connected · 3 branches · 3 Dockerfiles found`).
2. **Branch** becomes a dropdown with the repository's real branches.
3. **Source configuration** shows one button per folder that contains a Dockerfile (e.g. `web-server`, `app-server`). Click one: the Dockerfile path, build context and image name are filled in for you.
4. **Pre-command** (optional): commands run in the repository root after the clone and before `docker build`, one per line, e.g. `cp .env.example .env`. Detected `.env.example` files appear as one-click suggestions. If a command fails the build stops.
5. **Build image**. Building never pushes; pushing is a separate step.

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
- **CI (Continuous Integration):** CI Dashboard, Create Build, Build History, Docker Images, Registry Credentials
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
