#!/usr/bin/env bash
# One command: bash run.sh      (needs only Docker + Docker Compose)
set -euo pipefail
cd "$(dirname "$0")"

command -v docker >/dev/null || { echo "Docker is required"; exit 1; }
if docker compose version >/dev/null 2>&1; then DC="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then DC="docker-compose"
else echo "Docker Compose is required"; exit 1; fi

rand() { head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
if [ ! -f .env ]; then
  printf 'CLIENT_PORT=3000\nSERVER_PORT=5000\nENABLE_MYSQL=true\nCOMPOSE_PROFILES=mysql\nLOG_LEVEL=info\nMYSQL_ROOT_PASSWORD=%s\nDB_PASSWORD=%s\nCREDENTIAL_KEY=%s\nAPI_TOKEN=\n' \
    "$(rand 16)" "$(rand 16)" "$(rand 32)" > .env
  chmod 600 .env
  echo "Created .env (back up CREDENTIAL_KEY: it decrypts saved registry credentials)"
fi
set -a; . ./.env; set +a
CP="${CLIENT_PORT:-3000}"; SP="${SERVER_PORT:-5000}"

# Storage feature flag: the MySQL container only exists when ENABLE_MYSQL is on
case "$(printf '%s' "${ENABLE_MYSQL:-true}" | tr 'A-Z' 'a-z')" in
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
  curl -fs "http://127.0.0.1:$SP/api/health" >/dev/null 2>&1 && break
  printf "."; sleep 2
done; echo
curl -s "http://127.0.0.1:$SP/api/health" || true; echo
echo
echo "UI:     http://localhost:$CP"
echo "API:    http://localhost:$SP/api/health"
echo "Killercoda: menu (top-right) > Traffic / Ports > $CP > Access"
echo "Logs:   $DC logs -f server      Stop: $DC down"
