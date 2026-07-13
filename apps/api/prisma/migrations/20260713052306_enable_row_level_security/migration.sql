-- Defense-in-depth tenant isolation (see docs/02-database.md §4).
--
-- IMPORTANT — this migration is intentionally dormant on deploy: Postgres
-- table OWNERS bypass row-level security by default, and the API currently
-- connects using the same role that owns these tables (the migration
-- role), so nothing about application behavior changes when this runs.
-- Tenant isolation continues to be enforced in the NestJS service layer
-- (TripsService.assertAccess and friends) exactly as before.
--
-- To actually ACTIVATE enforcement as a second layer of defense:
--   1. Create a less-privileged role for the running API (not the table
--      owner), e.g. `CREATE ROLE app_user LOGIN PASSWORD '...';` and
--      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA
--      public TO app_user;`, and point DATABASE_URL at it.
--   2. Wrap tenant-scoped Prisma calls in a transaction that runs
--      `SET LOCAL app.current_user_id = '<uuid>'` (and
--      `app.current_agency_id` when set) before the query, so the
--      policies below have something to check against. A Prisma
--      `$extends` client extension is the natural place to do this once
--      it's worth the added round-trip cost.
-- Until both steps are done, treat these policies as staged, not active.
--
-- Column names below are camelCase (quoted) — Prisma only snake_cases
-- table names here (via @@map), not columns; see 20260713040701_init.

ALTER TABLE "trips" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "trip_collaborators" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "itinerary_days" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "itinerary_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "transportation_bookings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "vehicles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "vehicle_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "accommodation_bookings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rooms" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "room_assignments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "trip_participants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_suggestion_requests" ENABLE ROW LEVEL SECURITY;

-- A user may see a trip if they organize it, are an agency-mate (same
-- agencyId), or are an explicit collaborator on it.
CREATE POLICY tenant_isolation ON "trips"
  USING (
    "organizerId"::text = current_setting('app.current_user_id', true)
    OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
    OR "id" IN (
      SELECT "tripId" FROM "trip_collaborators"
      WHERE "userId"::text = current_setting('app.current_user_id', true)
    )
  );

CREATE POLICY tenant_isolation ON "trip_collaborators"
  USING (
    "tripId" IN (
      SELECT "id" FROM "trips"
      WHERE "organizerId"::text = current_setting('app.current_user_id', true)
         OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
    )
  );

CREATE POLICY tenant_isolation ON "itinerary_days"
  USING (
    "tripId" IN (
      SELECT "id" FROM "trips"
      WHERE "organizerId"::text = current_setting('app.current_user_id', true)
         OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
         OR "id" IN (SELECT "tripId" FROM "trip_collaborators" WHERE "userId"::text = current_setting('app.current_user_id', true))
    )
  );

CREATE POLICY tenant_isolation ON "itinerary_items"
  USING (
    "tripId" IN (
      SELECT "id" FROM "trips"
      WHERE "organizerId"::text = current_setting('app.current_user_id', true)
         OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
         OR "id" IN (SELECT "tripId" FROM "trip_collaborators" WHERE "userId"::text = current_setting('app.current_user_id', true))
    )
  );

CREATE POLICY tenant_isolation ON "transportation_bookings"
  USING (
    "tripId" IN (
      SELECT "id" FROM "trips"
      WHERE "organizerId"::text = current_setting('app.current_user_id', true)
         OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
         OR "id" IN (SELECT "tripId" FROM "trip_collaborators" WHERE "userId"::text = current_setting('app.current_user_id', true))
    )
  );

CREATE POLICY tenant_isolation ON "vehicles"
  USING (
    "tripId" IN (
      SELECT "id" FROM "trips"
      WHERE "organizerId"::text = current_setting('app.current_user_id', true)
         OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
         OR "id" IN (SELECT "tripId" FROM "trip_collaborators" WHERE "userId"::text = current_setting('app.current_user_id', true))
    )
  );

CREATE POLICY tenant_isolation ON "vehicle_assignments"
  USING (
    "vehicleId" IN (
      SELECT "id" FROM "vehicles" WHERE "tripId" IN (
        SELECT "id" FROM "trips"
        WHERE "organizerId"::text = current_setting('app.current_user_id', true)
           OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
           OR "id" IN (SELECT "tripId" FROM "trip_collaborators" WHERE "userId"::text = current_setting('app.current_user_id', true))
      )
    )
  );

CREATE POLICY tenant_isolation ON "accommodation_bookings"
  USING (
    "tripId" IN (
      SELECT "id" FROM "trips"
      WHERE "organizerId"::text = current_setting('app.current_user_id', true)
         OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
         OR "id" IN (SELECT "tripId" FROM "trip_collaborators" WHERE "userId"::text = current_setting('app.current_user_id', true))
    )
  );

CREATE POLICY tenant_isolation ON "rooms"
  USING (
    "accommodationBookingId" IN (
      SELECT "id" FROM "accommodation_bookings" WHERE "tripId" IN (
        SELECT "id" FROM "trips"
        WHERE "organizerId"::text = current_setting('app.current_user_id', true)
           OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
           OR "id" IN (SELECT "tripId" FROM "trip_collaborators" WHERE "userId"::text = current_setting('app.current_user_id', true))
      )
    )
  );

CREATE POLICY tenant_isolation ON "room_assignments"
  USING (
    "roomId" IN (
      SELECT "id" FROM "rooms" WHERE "accommodationBookingId" IN (
        SELECT "id" FROM "accommodation_bookings" WHERE "tripId" IN (
          SELECT "id" FROM "trips"
          WHERE "organizerId"::text = current_setting('app.current_user_id', true)
             OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
             OR "id" IN (SELECT "tripId" FROM "trip_collaborators" WHERE "userId"::text = current_setting('app.current_user_id', true))
        )
      )
    )
  );

CREATE POLICY tenant_isolation ON "trip_participants"
  USING (
    "tripId" IN (
      SELECT "id" FROM "trips"
      WHERE "organizerId"::text = current_setting('app.current_user_id', true)
         OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
         OR "id" IN (SELECT "tripId" FROM "trip_collaborators" WHERE "userId"::text = current_setting('app.current_user_id', true))
    )
  );

CREATE POLICY tenant_isolation ON "documents"
  USING (
    "tripId" IN (
      SELECT "id" FROM "trips"
      WHERE "organizerId"::text = current_setting('app.current_user_id', true)
         OR ("agencyId" IS NOT NULL AND "agencyId"::text = current_setting('app.current_agency_id', true))
         OR "id" IN (SELECT "tripId" FROM "trip_collaborators" WHERE "userId"::text = current_setting('app.current_user_id', true))
    )
  );

-- AI suggestion requests are user-scoped even before a trip exists
-- (tripId is null until /apply), so this policy checks the requester
-- directly rather than joining through trips.
CREATE POLICY tenant_isolation ON "ai_suggestion_requests"
  USING ("requestedById"::text = current_setting('app.current_user_id', true));
