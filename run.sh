#!/usr/bin/env bash
# One command: bash run.sh      (needs only Docker + Docker Compose)
# All settings come from .env. There are no built-in defaults: a missing value stops the script and names it.
set -euo pipefail
cd "$(dirname "$0")"

command -v docker >/dev/null || { echo "Docker is required"; exit 1; }
if docker compose version >/dev/null 2>&1; then DC="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then DC="docker-compose"
else echo "Docker Compose is required"; exit 1; fi

rand() { head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
if [ ! -f .env ]; then
  [ -f .env.example ] || { echo ".env.example is missing"; exit 1; }
  # first run: copy the example and replace the placeholder secrets with random ones
  sed -e "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=$(rand 16)|" \
      -e "s|^DB_PASSWORD=.*|DB_PASSWORD=$(rand 16)|" \
      -e "s|^CREDENTIAL_KEY=.*|CREDENTIAL_KEY=$(rand 32)|" .env.example > .env
  chmod 600 .env
  echo "Created .env from .env.example (back up CREDENTIAL_KEY: it decrypts saved credentials)"
fi
set -a; . ./.env; set +a

# Every required setting must be present in .env (optional: API_TOKEN, DB_URL, DB_SSL, DB_CONNECTION_LIMIT)
REQUIRED="CLIENT_PORT SERVER_PORT SERVER_HOST CORS_ORIGIN VITE_API_URL ENABLE_MYSQL DB_HOST DB_PORT DB_USER DB_PASSWORD DB_NAME MYSQL_ROOT_PASSWORD CREDENTIAL_KEY DOCKER_PATH WORKSPACE_DIR MAX_CONCURRENT_BUILDS KEEP_WORKSPACE ALLOW_PRE_COMMANDS DEFAULT_BRANCH DEFAULT_TAG LOG_LEVEL"
missing=""
for k in $REQUIRED; do [ -n "${!k:-}" ] || missing="$missing $k"; done
if [ -n "$missing" ]; then
  echo "These settings are missing or empty in .env:$missing"
  echo "Add them (see .env.example) and run again."
  exit 1
fi
case "$CREDENTIAL_KEY" in REPLACE_*) echo "CREDENTIAL_KEY is still the placeholder. Generate one: openssl rand -hex 32"; exit 1;; esac

# Storage feature flag: the MySQL container only exists when ENABLE_MYSQL is on
case "$(printf '%s' "$ENABLE_MYSQL" | tr 'A-Z' 'a-z')" in
  0|false|off|no|disable|disabled) export ENABLE_MYSQL=false COMPOSE_PROFILES=""; echo "Storage: session memory (MySQL disabled)";;
  *) export ENABLE_MYSQL=true COMPOSE_PROFILES="mysql"; echo "Storage: MySQL";;
esac

# docker-compose 1.29 crashes ('ContainerConfig') when recreating containers; removing them first avoids it.
# Volumes (database, workspaces) are kept.
# (the mysql profile is included so a MySQL container from an earlier run is stopped when the flag is now off)
COMPOSE_PROFILES=mysql $DC down --remove-orphans
$DC up -d --build

printf "Waiting for the server"
for _ in $(seq 1 60); do
  curl -fs "http://127.0.0.1:$SERVER_PORT/api/health" >/dev/null 2>&1 && break
  printf "."; sleep 2
done; echo
curl -s "http://127.0.0.1:$SERVER_PORT/api/health" || true; echo
echo
echo "UI:     http://localhost:$CLIENT_PORT"
echo "API:    http://localhost:$SERVER_PORT/api/health"
echo "Killercoda: menu (top-right) > Traffic / Ports > $CLIENT_PORT > Access"
echo "Logs:   $DC logs -f server      Stop: $DC down"
