#!/usr/bin/env bash
# Run on the Lightsail instance (as the 'deploy' user) to ship a new release.
# Wire this into a CI workflow_dispatch step via SSH, or run manually.
set -euo pipefail

APP_DIR="/opt/tourism-planner"
COMPOSE_FILE="infra/docker/docker-compose.prod.yml"
ENV_FILE="infra/docker/.env"

cd "$APP_DIR"

echo "==> Pulling latest code"
git fetch origin main
git reset --hard origin/main

echo "==> Building images"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" build

echo "==> Running database migrations (blocks deploy on failure)"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" run --rm api npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma

echo "==> Rolling out containers"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --remove-orphans

echo "==> Pruning old images"
docker image prune -f

echo "==> Deploy complete. Tailing logs (ctrl-C to exit, containers keep running):"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" logs -f --tail=50
