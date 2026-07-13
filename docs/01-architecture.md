# Tourism Planning System — System Architecture

## 1. Overview

A multi-tenant SaaS platform for trip organizers (travel agencies, tour leaders,
corporate event planners) to build, manage, and share detailed multi-day group
itineraries — replacing spreadsheets with a structured, collaborative tool.

**Primary tenant unit:** Agency (or an individual Trip Organizer acting as a
one-person agency). All data is scoped by `agency_id` for row-level isolation,
so the same schema serves single users today and multi-seat agencies later
without a migration.

## 2. High-Level Architecture

```
                                   ┌─────────────────────────┐
                                   │        Route 53 /        │
                                   │   Cloudflare (DNS + CDN) │
                                   └────────────┬─────────────┘
                                                │
                                   ┌────────────▼─────────────┐
                                   │   Nginx (reverse proxy,   │
                                   │   TLS termination, gzip)  │
                                   │   AWS Lightsail instance  │
                                   └──────┬─────────────┬──────┘
                                          │             │
                         ┌────────────────▼──┐     ┌────▼─────────────────┐
                         │  Next.js Web App    │     │  NestJS API Server   │
                         │  (SSR + PWA)         │     │  (REST + WebSocket)  │
                         │  Docker container     │────▶  Docker container    │
                         └───────────────────────┘     └────┬─────┬─────┬───┘
                                                             │     │     │
                                        ┌────────────────────┘     │     └─────────────────┐
                                        │                          │                       │
                              ┌─────────▼────────┐      ┌──────────▼─────────┐   ┌─────────▼─────────┐
                              │   PostgreSQL 16    │      │   Redis 7           │   │  S3-compatible      │
                              │   (Lightsail Managed│      │  (cache, queues,     │   │  Object Storage     │
                              │   DB or container)  │      │   BullMQ jobs,       │   │  (Lightsail Bucket) │
                              └─────────────────────┘      │   sessions, rate-    │   └──────────────────────┘
                                                            │   limit counters)   │
                                                            └──────────────────────┘

                         External integrations (called from NestJS API layer):
                         ┌───────────────────┐  ┌───────────────────────┐  ┌────────────────────┐
                         │ Google Maps APIs    │  │ LLM Provider (Claude/  │  │ Currency Exchange    │
                         │ (Places, Directions, │  │ GPT) for AI Planner    │  │ Rate API             │
                         │ Distance Matrix)     │  └────────────────────────┘  └────────────────────┘
                         └───────────────────┘
```

## 3. Architectural Style

- **Modular monolith** (NestJS) for the backend at MVP stage — organized as
  self-contained feature modules (Trips, Itinerary, Budget, Transportation,
  Accommodation, Participants, AI Planner, Documents) each with its own
  controller/service/repository layer, sharing one Postgres database via a
  single Prisma/TypeORM schema.
  - Chosen over microservices because: single small team, one deploy target
    (Lightsail), and premature service splitting adds ops overhead without
    payoff at this scale. Module boundaries are still enforced in code (no
    cross-module direct repository access — only via service interfaces) so
    it can be split into services later (e.g. AI Planner, Document Generator
    as separate workers) without a rewrite.
- **BFF pattern**: Next.js server components/route handlers talk to the
  NestJS API over an internal Docker network; the browser never calls
  NestJS directly for SSR'd pages, only for client-side mutations
  (itinerary drag-and-drop, live budget updates) via the public API + JWT.
- **Event-driven side effects**: Domain events (e.g. `TripCreated`,
  `ItineraryItemUpdated`, `ParticipantInvited`) are emitted internally and
  consumed by a BullMQ worker (same NestJS codebase, separate process) for
  async work: PDF generation, email/notification sending, AI itinerary
  generation, exchange-rate refresh.

## 4. Core Components

| Component | Responsibility |
|---|---|
| **Web App (Next.js)** | SSR marketing + auth pages, itinerary builder UI, dashboards, PWA shell |
| **API Server (NestJS)** | Auth, all CRUD, business rules, permission checks, orchestrates integrations |
| **Worker Process (NestJS + BullMQ)** | PDF generation, AI itinerary generation, email/SMS notifications, scheduled jobs (currency sync, reminders) |
| **PostgreSQL** | System of record — relational, strong consistency for bookings/budgets |
| **Redis** | Session/JWT-refresh blocklist, API response caching, BullMQ queue backend, rate limiting |
| **S3-compatible storage** | Trip cover images, participant documents, generated PDFs, user avatars |
| **Nginx** | TLS termination, reverse proxy to web/api containers, static asset caching, gzip/brotli |

## 5. Multi-Tenancy & Permission Model

- Every tenant-scoped table carries `agency_id`. A Postgres **Row Level
  Security (RLS)** policy (Phase 2 hardening) restricts rows to the
  requesting agency; at MVP this is enforced in the NestJS service layer via
  a `TenantScopeGuard` that injects `agency_id` from the JWT into every
  query.
- **Roles** (see `02-database.md` for schema): `super_admin` (platform-wide),
  `agency_admin` (owns an agency, manages seats/billing), `trip_organizer`
  (creates/edits trips within their agency), `participant` (read-only + self
  check-in/RSVP on trips they're invited to).
- Role checks implemented as NestJS Guards (`RolesGuard`) + a `CASL`-based
  ability layer for fine-grained per-trip permissions (e.g. an organizer
  can be a collaborator on another organizer's trip without being an admin).

## 6. Request Flow Example — Building an Itinerary Day

1. Browser (Next.js client component) drags an activity card → optimistic
   UI update → `PATCH /trips/:tripId/itinerary/:itemId` with JWT bearer token.
2. Nginx routes `/api/*` to the NestJS container.
3. `JwtAuthGuard` validates token (signature + Redis blocklist check for
   revoked tokens) → `TenantScopeGuard` confirms `agency_id` match →
   `RolesGuard`/CASL confirms the user can edit this trip.
4. `ItineraryService` validates business rules (no overlapping time blocks
   for the same day unless explicitly allowed, end > start, etc.), persists
   via Prisma, emits `ItineraryItemUpdated` event.
5. Response returns updated item; a WebSocket (Socket.IO/Nest Gateway) event
   is broadcast to other collaborators viewing the same trip for real-time
   sync.
6. Worker picks up the event asynchronously to invalidate the trip's cached
   PDF/summary and Redis-cached itinerary payload.

## 7. Caching Strategy

- Redis caches: rendered itinerary JSON per trip (`trip:{id}:itinerary`,
  invalidated on write), Google Maps geocoding/place lookups (7-day TTL,
  since place data rarely changes and this API is billed per call),
  currency exchange rates (24h TTL), and generated AI suggestions
  (per input hash, 30-day TTL) to avoid re-billing LLM calls for repeat
  queries.
- HTTP caching: Next.js ISR for public trip-summary share pages; Nginx
  caches static assets (`_next/static`) with long TTL + hashed filenames.

## 8. Scalability Path

| Stage | Setup |
|---|---|
| MVP (0–500 agencies) | Single Lightsail instance (4GB), Docker Compose: web + api + worker + nginx containers, managed Lightsail Postgres + Redis container |
| Growth (500–5000 agencies) | Split into 2 Lightsail instances (web+nginx / api+worker), managed Lightsail Postgres upgraded tier, managed Redis, S3 bucket + CDN for assets |
| Scale (5000+ agencies) | Move to ECS/Lightsail Containers with autoscaling, read replicas for Postgres, dedicated worker fleet, extract AI Planner + Document Generator into separate services, add API Gateway + WAF |

## 9. Security

- JWT access tokens (15 min TTL) + rotating refresh tokens (httpOnly,
  Secure, SameSite=Strict cookie), refresh-token family revocation stored
  in Redis to detect reuse/theft.
- Argon2id password hashing.
- Input validation via `class-validator` DTOs on every endpoint; global
  `ValidationPipe` with whitelist + forbidNonWhitelisted.
- Rate limiting (`@nestjs/throttler` + Redis store) per-IP and per-user.
- File uploads: signed S3 PUT URLs generated server-side, MIME/size
  validated before signing, virus-scan hook (ClamAV in worker) before
  marking an upload "ready" for anything user-generated (documents).
- Secrets via environment variables injected at container runtime (Lightsail
  instance's `.env`, never committed); rotated via redeploy.
- All external API keys (Google Maps, LLM provider) are server-side only —
  never exposed to the browser bundle; Maps JS API on the frontend uses a
  domain-restricted browser key with a tight HTTP referrer allowlist.

## 10. Observability

- Structured JSON logs (Pino) shipped to stdout → captured by Docker →
  optionally forwarded to a log aggregator later (CloudWatch agent or
  Better Stack).
- Health check endpoints (`/health`, `/health/db`, `/health/redis`) for
  container orchestration and uptime monitoring.
- Error tracking via Sentry (self-hosted-optional; SaaS tier fine for MVP).
