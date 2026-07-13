# Database Design

Canonical schema source: [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma).
This document explains the model and the reasoning behind it. Prisma generates
SQL migrations from that file — never hand-edit the database without going
through a Prisma migration.

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    AGENCY ||--o{ USER : employs
    AGENCY ||--o{ TRIP : owns
    USER ||--o{ TRIP : organizes
    USER ||--o{ TRIP_COLLABORATOR : "collaborates on"
    TRIP ||--o{ TRIP_COLLABORATOR : has
    TRIP ||--o{ ITINERARY_DAY : contains
    ITINERARY_DAY ||--o{ ITINERARY_ITEM : contains
    TRIP ||--o{ ITINERARY_ITEM : contains
    ITINERARY_ITEM ||--o| TRANSPORTATION_BOOKING : "detail for"
    ITINERARY_ITEM ||--o| ACCOMMODATION_BOOKING : "detail for"
    TRIP ||--o{ TRANSPORTATION_BOOKING : has
    TRIP ||--o{ ACCOMMODATION_BOOKING : has
    TRIP ||--o{ VEHICLE : has
    TRIP ||--o{ TRIP_PARTICIPANT : has
    VEHICLE ||--o{ VEHICLE_ASSIGNMENT : seats
    TRIP_PARTICIPANT ||--o{ VEHICLE_ASSIGNMENT : rides
    TRIP_PARTICIPANT ||--o| VEHICLE : drives
    ACCOMMODATION_BOOKING ||--o{ ROOM : has
    ROOM ||--o{ ROOM_ASSIGNMENT : houses
    TRIP_PARTICIPANT ||--o{ ROOM_ASSIGNMENT : "assigned to"
    USER ||--o{ TRIP_PARTICIPANT : "is (optional)"
    TRIP ||--o{ DOCUMENT : generates
    TRIP ||--o{ AI_SUGGESTION_REQUEST : requests
    USER ||--o{ AI_SUGGESTION_REQUEST : makes
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ REFRESH_TOKEN : holds
```

## 2. Key Design Decisions

**Money as integers.** Every cost field is `*Minor` (integer minor units,
e.g. cents) paired with a `currency` ISO code, never a float. Prevents
rounding drift across thousands of budget line items. Conversion to display
currency happens at the API/presentation layer using `CurrencyRate` snapshots,
never by mutating stored values.

**`ItineraryItem` is the spine of the trip.** Every visible timeline
entry — travel leg, meal, activity, hotel stay — is one row here, with a
`type` (for UI rendering/color-coding) and a separate `budgetCategory` (for
financial roll-ups), because the two taxonomies don't always match one-to-one
(e.g. a `TRAVEL` item is categorized under `TRANSPORTATION` budget, an
`ACCOMMODATION` item under `ACCOMMODATION` budget).

**Detail tables hang off `ItineraryItem` via optional 1:1.**
`TransportationBooking` and `AccommodationBooking` carry the operational
detail (booking references, check-in dates, driver/vehicle assignment) that
doesn't belong on the generic timeline row. The link is optional both ways:
you can log a transport cost before it has a timeline slot, and a plain
`TRAVEL` note doesn't need a full booking record. Their costs still roll into
budget totals independent of whether an `ItineraryItem` exists, so the budget
summary query unions `ItineraryItem`, `TransportationBooking`, and
`AccommodationBooking` costs by category rather than assuming everything
funnels through one table.

**Participants are not always Users.** `TripParticipant.userId` is nullable —
group trips routinely include guests who never create an account (kids,
one-off attendees). Guest name/email/phone are stored directly on the
participant row. When a guest later registers, `userId` can be backfilled.

**Driver/vehicle modeling stays flat.** Rather than a separate `Driver`
entity, `isDriver` + `driverLicenseNumber` live directly on
`TripParticipant` — a driver is a participant with extra attributes, not a
distinct concept. `Vehicle.driverParticipantId` points back to that
participant.

**AI suggestions are cached and audited.** `AiSuggestionRequest.inputHash`
(hash of normalized destination/budget/days/interests) lets the API check
Redis/DB for an existing result before calling the LLM again, and keeps a
durable record of what was generated for support/debugging — LLM output is
non-deterministic and users will ask "why did it suggest X."

**Multi-tenancy is a nullable `agencyId`, not a hard requirement.** A solo
Trip Organizer signs up without an agency; `User.agencyId` stays null and
they operate as an implicit one-person tenant scoped by `organizerId`
instead. When "Travel Agency" features ship (see `06-future-saas.md`), they
create/join an `Agency` and existing trips keep working unchanged. This
avoids forcing agency creation on every signup while keeping the schema
ready for the multi-seat case without a later migration reshaping `Trip`.

**Soft multi-currency.** `Trip.baseCurrency` is the trip's reporting
currency; every cost-bearing row stores its own transaction currency. Budget
roll-ups convert to `baseCurrency` at read time using the latest
`CurrencyRate`, so historical entries aren't silently rewritten when rates
move — the *actual cost paid* in its original currency is never lost.

**Refresh token rotation table**, not JWT-only stateless auth, because
group-trip organizers manage sensitive participant PII (emergency contacts,
payment amounts) — token family revocation on reuse detection is worth the
one extra table.

## 3. Indexing Notes

- All tenant-owned tables index their parent FK (`tripId`, `agencyId`) since
  every query is scoped that way.
- `AiSuggestionRequest.inputHash` is indexed for cache-hit lookups.
- `RefreshToken.family` is indexed to revoke an entire token lineage in one
  query on theft detection.
- Composite uniques (`[tripId, dayNumber]`, `[roomId, participantId]`,
  `[vehicleId, participantId]`, `[tripId, userId]` on collaborators) enforce
  invariants at the DB layer instead of relying on application code alone.

## 4. Row-Level Security (staged, not yet active)

Tenant isolation is enforced in the NestJS service layer (`TripsService.assertAccess`
and every other service that calls it — see `01-architecture.md §5`). Migration
`20260713052306_enable_row_level_security` adds Postgres RLS policies on every
tenant-scoped table as defense-in-depth, keyed on `organizerId`/`agencyId`/
trip-collaborator membership via `current_setting('app.current_user_id')` /
`app.current_agency_id`.

That migration is **dormant by design**: Postgres table owners bypass RLS
unless `FORCE ROW LEVEL SECURITY` is set, and the API currently connects as
the owning role, so applying it changed nothing about runtime behavior —
it was safe to ship without a coordinated cutover. Activating real
enforcement requires two more steps, documented in the migration file's
header comment:

1. Create a non-owner `app_user` Postgres role for the running API and
   point `DATABASE_URL` at it.
2. Wrap tenant-scoped Prisma calls in a transaction that runs
   `SET LOCAL app.current_user_id = '<uuid>'` before the query — a Prisma
   `$extends` client extension is the natural place for this once it's
   worth the added per-request round trip.

Until both are done, the policies are verified-correct SQL sitting inert —
treat "RLS is migrated in" and "RLS is enforced" as different claims.
