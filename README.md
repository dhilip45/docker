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
**Create Build**: public HTTPS repo URL, auth **None (public HTTPS)**, folder holding the Dockerfile (**Root** if it is at the top, **Custom** for e.g. `web-server/Dockerfile` with context `web-server`), image name, then **Build image**. Building never pushes; pushing is a separate step.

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
| `port is already allocated` | change `CLIENT_PORT` / `SERVER_PORT` in `.env` |
| `Cannot connect to the Docker daemon` in builds | the server needs `/var/run/docker.sock` (set in compose) |

## Security note
The server mounts `/var/run/docker.sock`, which gives it full control of the host's Docker. Fine for labs and trusted networks; set `API_TOKEN` in `.env` and put it behind a firewall/VPN before exposing it publicly.
