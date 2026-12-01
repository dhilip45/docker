#!/usr/bin/env bash
# One-shot installer/runner for Killercoda (Ubuntu playground). Usage: ./killercoda.sh
set -euo pipefail
cd "$(dirname "$0")"

# 1) Node.js 18+
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 18 ]; then
  echo "Installing Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
command -v git >/dev/null || apt-get install -y git
command -v docker >/dev/null || { echo "Docker not found"; exit 1; }

# 2) docker compose (plugin or legacy binary)
if docker compose version >/dev/null 2>&1; then DC="docker compose"
elif command -v docker-compose >/dev/null; then DC="docker-compose"
else apt-get install -y docker-compose-plugin && DC="docker compose"; fi

rand() { node -e "console.log(require('crypto').randomBytes($1).toString('hex'))"; }

# 3) config (HOST=0.0.0.0 so Killercoda's traffic proxy can reach it; no API token for the demo)
if [ ! -f backend/.env ]; then
  DBPW=$(rand 16); ROOTPW=$(rand 16)
  printf 'MYSQL_ROOT_PASSWORD=%s\nDB_PASSWORD=%s\n' "$ROOTPW" "$DBPW" > .env.db
  cp backend/.env.example backend/.env
  sed -i "s|^DB_PASSWORD=.*|DB_PASSWORD=$DBPW|; s|^CREDENTIAL_KEY=.*|CREDENTIAL_KEY=$(rand 32)|; s|^API_TOKEN=.*|API_TOKEN=|; s|^WORKSPACE_DIR=.*|WORKSPACE_DIR=$PWD/workspaces|; s|^HOST=.*|HOST=0.0.0.0|" backend/.env
fi
mkdir -p workspaces

# 4) MySQL (waits until healthy)
$DC --env-file .env.db -f docker-compose.db.yml up -d --wait

# 5) deps + UI build
(cd backend && npm install --no-audit --no-fund)
(cd frontend && npm install --no-audit --no-fund && npm run build)

# 6) run backend (serves the built UI) in the background
pkill -f "node src/server.js" 2>/dev/null || true
(cd backend && nohup node src/server.js > ../server.log 2>&1 &)
for i in $(seq 1 30); do curl -fs http://127.0.0.1:5000/api/health >/dev/null && break; sleep 1; done
curl -s http://127.0.0.1:5000/api/health; echo
echo "Running. In Killercoda open: menu (top-right) > Traffic / Ports > port 5000 (or custom port 5000)."
echo "Logs: tail -f $PWD/server.log"
