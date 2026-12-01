#!/usr/bin/env bash
# One-time setup: starts MySQL (Docker), writes backend/.env, installs deps, builds the UI.
set -euo pipefail
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Node.js 18+ is required"; exit 1; }
command -v docker >/dev/null || { echo "Docker is required"; exit 1; }
command -v git >/dev/null || { echo "git is required"; exit 1; }

rand() { node -e "console.log(require('crypto').randomBytes($1).toString('hex'))"; }

if [ ! -f backend/.env ]; then
  DBPW=$(rand 16); ROOTPW=$(rand 16)
  printf 'MYSQL_ROOT_PASSWORD=%s\nDB_PASSWORD=%s\n' "$ROOTPW" "$DBPW" > .env.db
  chmod 600 .env.db
  cp backend/.env.example backend/.env
  sed -i.bak "s|^DB_PASSWORD=.*|DB_PASSWORD=$DBPW|; s|^CREDENTIAL_KEY=.*|CREDENTIAL_KEY=$(rand 32)|; s|^API_TOKEN=.*|API_TOKEN=$(rand 24)|; s|^WORKSPACE_DIR=.*|WORKSPACE_DIR=$PWD/workspaces|; s|^HOST=.*|HOST=0.0.0.0|" backend/.env
  rm -f backend/.env.bak
  echo "Created backend/.env (back up CREDENTIAL_KEY: losing it makes saved registry credentials unrecoverable)"
fi
mkdir -p workspaces

echo "Starting MySQL..."
docker compose --env-file .env.db -f docker-compose.db.yml up -d --wait
echo "Installing dependencies..."
(cd backend && npm install --no-audit --no-fund)
(cd frontend && npm install --no-audit --no-fund && npm run build)
echo
echo "Setup complete. Start with: ./start.sh   then open http://127.0.0.1:5000"
echo "API token (enter it in Settings > API access): $(grep '^API_TOKEN=' backend/.env | cut -d= -f2)"
