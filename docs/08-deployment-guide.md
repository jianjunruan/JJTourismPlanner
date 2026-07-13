# Docker & AWS Lightsail Deployment Guide

Concrete config files referenced here live in `infra/` — this doc explains
how they fit together and how to stand up the environment. See
`infra/docker/docker-compose.yml`, `infra/nginx/`, and
`infra/lightsail/*.sh` (added in the code phase).

## 1. Container Topology

| Container | Image built from | Exposed to |
|---|---|---|
| `nginx` | `infra/nginx` | Public (80/443) |
| `web` | `apps/web/Dockerfile` | Internal only, proxied by nginx |
| `api` | `apps/api/Dockerfile` (HTTP entrypoint) | Internal only, proxied by nginx at `/api` |
| `worker` | Same `apps/api` image, `node dist/worker.js` command | Internal only, no inbound port |
| `postgres` | `postgres:16-alpine` (or Lightsail Managed Database — recommended for prod) | Internal only |
| `redis` | `redis:7-alpine` | Internal only |

`api` and `worker` share one image so a deploy always ships matching code
to both — no risk of the worker running stale business logic against a
newer API schema.

## 2. Local Development

```bash
cp infra/docker/.env.example infra/docker/.env   # fill in secrets
docker compose -f infra/docker/docker-compose.yml up --build
```

Runs Postgres + Redis + api (with hot-reload volume mount) + web (Next dev
server) + nginx. Migrations run automatically on `api` container start via
`prisma migrate deploy` in dev, or `prisma migrate dev` when explicitly
generating a new migration locally.

## 3. Production Image Build

Multi-stage Dockerfiles (added with the code) — build stage installs deps
and compiles TypeScript, runtime stage copies only `dist/` + production
`node_modules` into a slim `node:20-alpine` base, runs as a non-root user.
`apps/web` uses Next.js `output: "standalone"` so its runtime image doesn't
need the full `node_modules` tree either.

## 4. AWS Lightsail Setup (MVP stage — single instance)

### 4.1 Provision

1. Create a Lightsail instance: **Ubuntu 22.04**, "OS Only" blueprint,
   minimum **4 GB RAM / 2 vCPU** plan (Docker + Postgres + Redis + Node
   comfortably fit; 2GB is too tight once traffic grows).
2. Attach a **static IP**.
3. Create a **Lightsail Managed Database (PostgreSQL 16)** instance
   separately rather than running Postgres in a container — managed
   backups/failover are worth the extra monthly cost once real trip data
   exists; keep Redis containerized since it's cache/queue state, not a
   system of record, so losing it on redeploy is acceptable.
4. Create a **Lightsail Object Storage bucket** (S3-compatible) for cover
   images, documents, avatars.
5. Open ports **80, 443** (HTTP/HTTPS) and **22** (SSH, ideally restricted
   to your IP) in the Lightsail networking tab.

### 4.2 Instance Bootstrap (`infra/lightsail/setup-instance.sh`)

Installs Docker Engine + Compose plugin, creates the deploy user, sets up
the app directory, installs `certbot` for TLS. Run once per fresh instance.

### 4.3 DNS & TLS

1. Point your domain's A record at the Lightsail static IP.
2. Run `certbot --nginx -d yourdomain.com -d api.yourdomain.com` (or a
   single domain with `/api` path routing — see nginx conf) to provision
   Let's Encrypt certs; certbot's systemd timer auto-renews.

### 4.4 Environment Configuration

All secrets live in `/opt/tourism-planner/.env` on the instance (never
committed): `DATABASE_URL` (points at the Lightsail Managed DB), `REDIS_URL`,
`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_MAPS_API_KEY` (server
key, IP-restricted to the instance's static IP in Google Cloud Console),
`GOOGLE_MAPS_BROWSER_KEY` (referrer-restricted, safe for the frontend
bundle), `LLM_API_KEY`, `S3_ENDPOINT`/`S3_BUCKET`/`S3_ACCESS_KEY`/`S3_SECRET_KEY`,
`OAUTH_GOOGLE_CLIENT_ID/SECRET`, `OAUTH_FACEBOOK_APP_ID/SECRET`.

### 4.5 Deploy (`infra/lightsail/deploy.sh`)

```bash
# from your machine, or wired into CI:
ssh deploy@<instance-ip> 'cd /opt/tourism-planner && \
  git pull origin main && \
  docker compose -f infra/docker/docker-compose.prod.yml pull --ignore-buildable && \
  docker compose -f infra/docker/docker-compose.prod.yml build && \
  docker compose -f infra/docker/docker-compose.prod.yml run --rm api npx prisma migrate deploy && \
  docker compose -f infra/docker/docker-compose.prod.yml up -d --remove-orphans'
```

Migrations run as an explicit one-off step **before** swapping containers,
so a failed migration blocks the deploy instead of leaving `api` running
against a schema it doesn't expect.

### 4.6 Zero-ish-downtime notes

Single-instance Compose deploys have a brief restart gap. Acceptable for
MVP traffic; when that stops being acceptable (Growth stage in
`01-architecture.md §8`), move to two instances behind a Lightsail load
balancer and roll deploys instance-by-instance.

## 5. CI Pipeline (`.github/workflows/ci.yml`)

On every push: install deps → lint → typecheck → unit tests →
`prisma migrate diff` check (fails CI if schema drifted without a
migration) → build both Docker images (build-only, not pushed, to catch
Dockerfile breakage early). Deploy step is manual-trigger initially
(`workflow_dispatch` calling the same SSH deploy script) — auto-deploy on
merge to `main` is a Phase 6 hardening item once the team trusts the test
suite's coverage.

## 6. Backups & Recovery

- **Lightsail Managed Database**: enable automatic daily snapshots (built-in
  toggle in the Lightsail console), retain 7 days minimum. This is the
  primary recovery path for point-in-time issues (bad migration, accidental
  bulk delete).
- **S3 bucket**: enable versioning so accidental overwrites/deletes of
  generated PDFs/cover images are recoverable without a full restore.
- **Provider-independent `pg_dump`**: don't rely on Lightsail snapshots
  alone — they're tied to the Lightsail account. Run a weekly logical
  backup to a separate bucket:

  ```bash
  # Run from the instance (or a cron'd Lightsail cron job / GitHub Action):
  pg_dump "$DATABASE_URL" --format=custom --file="/tmp/backup-$(date +%F).dump"
  aws s3 cp "/tmp/backup-$(date +%F).dump" s3://tourism-planner-backups/ \
    --endpoint-url "$S3_ENDPOINT"
  rm "/tmp/backup-$(date +%F).dump"
  ```

  Retain at least 4 weekly dumps; prune older ones in the same script.

- **Restore drill** (do this at least once before you need it for real —
  an untested backup is not a backup):

  ```bash
  # Restore into a scratch database to verify the dump is valid and complete.
  createdb tourism_planner_restore_test
  pg_restore --dbname=tourism_planner_restore_test --clean --if-exists backup-2026-07-01.dump
  psql tourism_planner_restore_test -c "SELECT count(*) FROM trips;"
  dropdb tourism_planner_restore_test
  ```

  Document the last successful restore-drill date somewhere the on-call
  person will actually see it (README, runbook doc, wiki) — "we have
  backups" and "we've proven we can restore them" are different claims.

## 7. Monitoring

- **Lightsail instance metrics**: CPU, memory, network — built into the
  Lightsail console, no setup required. Set an alarm on sustained high CPU
  (a signal to move to the Growth-stage two-instance setup in
  `01-architecture.md §8`).
- **Application logs**: `docker compose logs -f` during initial rollout;
  forward container stdout (structured JSON via pino) to a log aggregator
  once volume justifies it — CloudWatch Logs agent is the lowest-friction
  option already living in AWS, or a hosted service (Better Stack, Axiom)
  if you want search/alerting without managing another AWS resource.
- **Error tracking (Sentry)**: wired up in `apps/api/src/observability/sentry.ts`
  — it's a no-op until `SENTRY_DSN` is set in `infra/docker/.env`, so there's
  nothing to configure to keep current behavior. Once you create a Sentry
  project, set the DSN and redeploy; every 5xx response and every failed AI
  planner job (`ai-planner.processor.ts`) starts reporting automatically.
  No frontend Sentry yet — add `@sentry/nextjs` to `apps/web` if client-side
  error visibility becomes worth the bundle-size cost.
- **Uptime check**: point an external pinger (UptimeRobot, Better Uptime,
  or even a scheduled GitHub Action hitting the endpoint) at
  `https://yourdomain.com/api/v1/health` on a 1-5 minute interval, alerting
  to email/Slack on failure. `/health/db` and `/health/redis` are useful for
  a *second*, lower-frequency check that distinguishes "API is up but its
  dependencies aren't" from a full outage — don't hit them as often as
  `/health` since they do real work (a query, a ping) on every call.
