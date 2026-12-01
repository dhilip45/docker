# DockerBuild Manager

Self-hosted Docker build and image push manager.

- `frontend/` React + Tailwind UI (Vite)
- `backend/` Node.js + Express API, runs on the host and uses the host's `git` and `docker`
- MySQL 8 (runs in Docker via `docker-compose.db.yml`, or use your own server)

## Quick start (Linux / macOS)

Requirements: Node.js 18+, Docker, git. Your user must be able to run `docker` without sudo.

```bash
./setup.sh     # starts MySQL, creates backend/.env with random secrets, installs, builds the UI
./start.sh     # starts the API and serves the UI
```

Open http://127.0.0.1:5000. `setup.sh` prints an API token; paste it in **Settings > API access**.
The database tables are created automatically on first start.

### Manual setup / Windows

1. Create a MySQL database and user (or `docker compose --env-file .env.db -f docker-compose.db.yml up -d`).
2. `cp backend/.env.example backend/.env` and fill in `DB_*`, `CREDENTIAL_KEY` (64 hex chars), `API_TOKEN`, `WORKSPACE_DIR`.
3. `cd backend && npm install`, then `cd ../frontend && npm install && npm run build`.
4. `cd backend && node src/server.js`

### Development

```bash
cd backend && npm run dev      # API on :5000
cd frontend && npm run dev     # UI on :3000, proxies /api to :5000
```

## How it works

1. **Create Build**: enter the repo, folder, Dockerfile, image name and tag, then Build. The backend clones the repo into a temporary workspace, runs `docker build`, and streams the log live. A build never pushes.
2. **Push** is a separate, manual step: pick a registry and a saved credential, then Push.
3. **Registry credentials** are encrypted (AES-256-GCM) in MySQL and never returned by the API.

See `backend/README.md` for the API list and security notes.

## Status

The backend passed a syntax check, but the full stack was not run end to end where it was written (no Docker, MySQL or network there). Expect to fix small issues on first run, and please report any errors you see.
