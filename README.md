# DockerBuild Manager

Self-hosted Docker build and image push manager.

```
docker-build/
├── client/               React + Tailwind UI, served by nginx   (default port 3000)
├── server/               Node.js + Express API                  (default port 5000)
├── docker-compose.yaml   client + server + MySQL
├── .env.example          ports and secrets
└── run.sh                optional one-command start
```

## Run (any machine with Docker + Compose)

```bash
./run.sh
```
or:
```bash
docker compose up -d --build        # older installs: docker-compose up -d --build
```
Open **http://localhost:3000**. Database tables are created on first start.
Killercoda: menu (top-right) > **Traffic / Ports** > **3000** > Access.

## Change the ports

Edit `.env` (copy it from `.env.example`), then re-run:

```
CLIENT_PORT=3000
SERVER_PORT=5000
```
```bash
docker compose up -d --build
```

## Using it
**Create Build** > public HTTPS repo URL, auth **None (public HTTPS)**, folder that holds the Dockerfile (**Root** if it is at the top), image name > **Build image**. Building never pushes; pushing is a separate step.

## Commands
```bash
docker compose ps                  # status
docker compose logs -f server      # API logs
docker compose down                # stop, keep data
docker compose down -v             # stop and wipe database + workspaces
```

## Security note
The server mounts `/var/run/docker.sock`, which gives it full control of the host's Docker. Fine for labs and trusted networks; protect it before exposing it publicly (set `API_TOKEN`).

## Development (no Docker)
`cd server && npm install && npm run dev` and `cd client && npm install && npm run dev` (needs your own MySQL; see `server/.env.example` values in `.env.example`).
