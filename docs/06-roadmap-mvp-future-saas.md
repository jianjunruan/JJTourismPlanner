# Development Roadmap, MVP Scope & Future SaaS Features

## 1. MVP Scope

Per your selection, MVP includes the full module set rather than a reduced
core — this doc sequences the build order so there's always a usable,
demoable product at the end of each phase instead of a big-bang release.

### Phase 0 — Foundations (this session)
- Monorepo scaffold, Prisma schema, NestJS module skeleton, Next.js app
  shell, Docker Compose dev environment, CI pipeline skeleton.

### Phase 1 — Identity & Trip Core
- Auth (register/login/JWT/refresh, Google + Facebook OAuth), Agency +
  User management, RBAC guards.
- Trip CRUD, trip collaborators, auto-generated `ItineraryDay` rows from
  trip date range.
- **Outcome:** an organizer can sign up and create a trip shell.

### Phase 2 — Itinerary Builder
- Itinerary item CRUD, drag-and-drop reorder endpoint, WebSocket live sync,
  timeline + calendar views, color coding by type.
- **Outcome:** the spreadsheet-replacement moment — a full day-by-day plan
  buildable in the UI.

### Phase 3 — Budget, Transportation, Accommodation
- Budget summary aggregation (category roll-ups, per-person, multi-currency).
- Transportation bookings + vehicle/driver assignment.
- Accommodation bookings + room/roommate assignment.
- **Outcome:** the operational detail a real group trip needs beyond the
  timeline — who's paying what, who's in which van/room.

### Phase 4 — Participants & Documents
- Participant management (invite, bulk invite, RSVP, check-in/out,
  emergency contacts).
- Document generator (itinerary PDF, participant list, budget report, trip
  summary) via async worker.
- **Outcome:** organizer can run the actual trip day-of and hand out
  printable materials.

### Phase 5 — Maps, AI Planner, PWA
- Google Maps integration (geocoding, places, route/day view, nearby
  attractions).
- AI Trip Planner (generate → review → apply to a real trip).
- PWA manifest/service worker, offline read of the current trip's itinerary,
  installability, responsive polish pass across breakpoints.
- **Outcome:** the full feature set described in the brief is live.

### Phase 6 — Hardening for commercial use
- ✅ Rate limiting tuning — auth endpoints (`register`/`login`: 5/min,
  `refresh`: 20/min) throttled tighter than the 120/min global default;
  see `apps/api/src/modules/auth/auth.controller.ts`.
- ✅ Sentry integration — no-op until `SENTRY_DSN` is set; see
  `apps/api/src/observability/sentry.ts` and `docs/08-deployment-guide.md §7`.
- ✅ Postgres RLS as defense-in-depth — policies are migrated in
  (`20260713052306_enable_row_level_security`) but **dormant** until a
  non-owner DB role + per-request session context are wired up; see the
  migration file's header comment and `docs/02-database.md §4` for the
  activation steps.
- ✅ Backup/restore runbook — concrete `pg_dump`/`pg_restore` commands and a
  restore-drill checklist in `docs/08-deployment-guide.md §6`.
- ✅ Uptime monitoring — documented external-pinger setup in
  `docs/08-deployment-guide.md §7`.
- ✅ Terms/privacy pages — template content (explicitly marked as such,
  not counsel-reviewed) at `/terms` and `/privacy`, linked from signup.
- ⬜ Load testing the itinerary WebSocket gateway — not yet done; the
  gateway hasn't been exercised beyond a handful of concurrent local test
  connections. Worth a real k6/Artillery pass with multiple simulated
  collaborators on one trip before onboarding agencies with large groups.
- ⬜ Billing stub — deferred; see Future SaaS Features below. No payment
  provider is wired up, so a stub UI without real billing logic would
  mostly be decorative.

Each phase ends in a deployed, demoable increment on the Lightsail
staging instance — not a local-only milestone — so scope creep within a
phase is visible immediately.

## 2. Explicitly Out of Scope for MVP

These are real product ideas but would dilute MVP focus; tracked below as
Future SaaS Features instead:
- Multi-agency marketplace / public trip discovery
- Payment collection from participants (Stripe Connect)
- Native mobile apps (PWA covers mobile for MVP)
- Offline-first full read/write sync (MVP PWA is read-mostly offline)
- Multi-language i18n beyond English

## 3. Future SaaS Features

Organized by the business lever they pull:

**Monetization**
- Subscription tiers (agency seat limits, trip limits, AI-generation
  quotas) via Stripe Billing.
- Per-participant payment collection + automatic budget reconciliation
  (`amountPaidMinor` already modeled on `TripParticipant` for this).
- White-label branded public share pages for agencies (custom domain, logo).

**Growth**
- Public trip template marketplace — organizers publish reusable itinerary
  templates other agencies can clone.
- Referral program for agencies onboarding sub-organizers.
- SEO-indexed public trip pages (opt-in) to drive inbound discovery.

**Product depth**
- Participant-facing mobile check-in with QR codes / geofenced day-of alerts.
- Automated conflict detection (double-booked venues, overlapping vehicle
  assignments) surfaced as builder warnings.
- Vendor/supplier CRM (recurring hotel/transport partners, negotiated rates).
- Multi-agency collaboration on a single trip (e.g. ground-handling agency
  + tour operator sharing one itinerary with scoped edit rights).
- Native iOS/Android apps once usage justifies the investment beyond PWA.

**Platform**
- Full Postgres RLS + audit-log-driven compliance reporting for enterprise
  agencies.
- Webhooks / public API for agencies to integrate with their own booking
  systems.
- Read-replica + multi-region deployment once traffic outgrows a single
  Lightsail instance (see `01-architecture.md §8`).

## 4. Sequencing Principle

Every phase after Phase 1 is additive to the schema already defined in
`02-database.md` — no phase requires a breaking migration of an earlier
phase's tables, which is why the schema was modeled in full upfront even
though the build ships incrementally.
