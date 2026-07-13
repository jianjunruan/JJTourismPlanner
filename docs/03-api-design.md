# API Design

Base URL: `https://api.<domain>/v1`. REST + JSON, versioned via URL prefix.
Real-time itinerary sync uses a Socket.IO namespace (`/v1/ws/trips`).

## 1. Conventions

- **Auth:** `Authorization: Bearer <access_token>` (JWT, 15 min TTL). Refresh
  via httpOnly cookie against `POST /v1/auth/refresh`.
- **Pagination:** cursor-based — `?limit=20&cursor=<opaque>`, response
  includes `{ data: [...], nextCursor: string | null }`.
- **Errors:** RFC 7807-style problem JSON:
  ```json
  { "statusCode": 422, "error": "VALIDATION_ERROR", "message": "endDateTime must be after startDateTime", "fields": { "endDateTime": "must be after startDateTime" } }
  ```
- **Money:** always transmitted as `{ amountMinor: number, currency: "USD" }`.
- **IDs:** UUID v4 strings throughout.
- **Idempotency:** mutating POSTs that create bookings accept an
  `Idempotency-Key` header (stored in Redis, 24h) to make client retries safe.
- All list endpoints support `?agencyId=` implicitly scoped from the JWT —
  never accepted as a client-supplied filter (prevents tenant-crossing).

## 2. Auth Module

| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | Email/password registration → sends verification email |
| POST | `/auth/login` | Email/password login → access token + refresh cookie |
| POST | `/auth/refresh` | Rotate refresh token → new access token |
| POST | `/auth/logout` | Revoke current refresh token family |
| GET | `/auth/google` | Redirect to Google OAuth consent |
| GET | `/auth/google/callback` | OAuth callback → issues tokens |
| GET | `/auth/facebook` / `/auth/facebook/callback` | Same, Facebook |
| POST | `/auth/verify-email` | Consume email verification token |
| POST | `/auth/forgot-password` | Send reset email |
| POST | `/auth/reset-password` | Consume reset token, set new password |
| GET | `/auth/me` | Current user profile + role + agency |

## 3. Users & Agencies

| Method | Path | Description | Roles |
|---|---|---|---|
| GET | `/agencies/:id` | Agency profile | agency members |
| PATCH | `/agencies/:id` | Update agency (name, logo, billing email) | agency_admin |
| GET | `/agencies/:id/members` | List members | agency_admin |
| POST | `/agencies/:id/members/invite` | Invite user by email with role | agency_admin |
| PATCH | `/agencies/:id/members/:userId` | Change role / deactivate | agency_admin |
| GET | `/users/:id` | User profile | self, admins |
| PATCH | `/users/:id` | Update profile/avatar | self |

## 4. Trip Management

| Method | Path | Description |
|---|---|---|
| GET | `/trips` | List trips for current agency/organizer (filter: status, date range, search) |
| POST | `/trips` | Create trip |
| GET | `/trips/:id` | Trip detail (summary — days/items fetched separately for payload size) |
| PATCH | `/trips/:id` | Update trip fields |
| DELETE | `/trips/:id` | Soft-cancel trip (sets status=CANCELLED) |
| POST | `/trips/:id/duplicate` | Clone trip incl. itinerary structure, new dates |
| POST | `/trips/:id/cover-image` | Request signed S3 upload URL for cover image |
| GET | `/trips/:id/collaborators` | List collaborators |
| POST | `/trips/:id/collaborators` | Add collaborator by email + role |
| DELETE | `/trips/:id/collaborators/:userId` | Remove collaborator |
| POST | `/trips/:id/share-link` | Generate/rotate public read-only share token |
| GET | `/public/trips/:shareToken` | Public read-only trip view (no auth) |

## 5. Itinerary Builder

| Method | Path | Description |
|---|---|---|
| GET | `/trips/:tripId/days` | List days (auto-generated from start/end date on trip create) |
| PATCH | `/trips/:tripId/days/:dayId` | Update day title/notes |
| GET | `/trips/:tripId/itinerary` | Full itinerary — days with nested items, timeline-ready |
| POST | `/trips/:tripId/itinerary/items` | Create item |
| PATCH | `/trips/:tripId/itinerary/items/:itemId` | Update item (drag/resize/edit) |
| POST | `/trips/:tripId/itinerary/items/:itemId/duplicate` | Duplicate item (same or another day) |
| PATCH | `/trips/:tripId/itinerary/items/reorder` | Bulk sortOrder update for drag-and-drop drop event |
| DELETE | `/trips/:tripId/itinerary/items/:itemId` | Delete item |
| GET | `/trips/:tripId/itinerary/calendar` | Items reshaped for calendar-view rendering |

**WebSocket events** (namespace `/v1/ws/trips`, room = `trip:{tripId}`):
`item:created`, `item:updated`, `item:deleted`, `item:reordered`,
`participant:updated` — broadcast to all collaborators viewing a trip for
live multi-editor sync.

## 6. Budget Management

| Method | Path | Description |
|---|---|---|
| GET | `/trips/:tripId/budget/summary` | Totals by category, per-person cost, actual vs. estimated, remaining |
| GET | `/trips/:tripId/budget/lines` | Flattened list of all cost-bearing rows (items + bookings) |
| PATCH | `/trips/:tripId/budget` | Set `totalBudgetMinor`, base currency |
| GET | `/currency/rates?base=USD&targets=SGD,MYR` | Cached exchange rates (proxied + cached from provider) |

`budget/summary` response shape:
```json
{
  "baseCurrency": "USD",
  "totalBudgetMinor": 500000,
  "estimatedTotalMinor": 462300,
  "actualTotalMinor": 210500,
  "remainingMinor": 289500,
  "perPersonEstimatedMinor": 46230,
  "byCategory": [
    { "category": "ACCOMMODATION", "estimatedMinor": 180000, "actualMinor": 90000 }
  ]
}
```

## 7. Transportation

| Method | Path | Description |
|---|---|---|
| GET | `/trips/:tripId/transportation` | List bookings |
| POST | `/trips/:tripId/transportation` | Create booking (mode, pickup/dropoff, cost, reference) |
| PATCH | `/trips/:tripId/transportation/:id` | Update booking |
| DELETE | `/trips/:tripId/transportation/:id` | Remove booking |
| GET | `/trips/:tripId/vehicles` | List vehicles |
| POST | `/trips/:tripId/vehicles` | Create vehicle + assign driver |
| POST | `/trips/:tripId/vehicles/:id/assignments` | Assign participant to vehicle seat |
| DELETE | `/trips/:tripId/vehicles/:id/assignments/:participantId` | Remove assignment |

## 8. Accommodation

| Method | Path | Description |
|---|---|---|
| GET | `/trips/:tripId/accommodation` | List bookings |
| POST | `/trips/:tripId/accommodation` | Create booking |
| PATCH | `/trips/:tripId/accommodation/:id` | Update booking |
| POST | `/trips/:tripId/accommodation/:id/rooms` | Add room |
| POST | `/trips/:tripId/accommodation/:id/rooms/:roomId/assignments` | Assign participant to room |
| DELETE | `/trips/:tripId/accommodation/:id/rooms/:roomId/assignments/:participantId` | Unassign |

## 9. Participants

| Method | Path | Description |
|---|---|---|
| GET | `/trips/:tripId/participants` | List (filter by status) |
| POST | `/trips/:tripId/participants` | Add participant (registered user or guest) |
| POST | `/trips/:tripId/participants/bulk-invite` | CSV/email-list bulk invite |
| PATCH | `/trips/:tripId/participants/:id` | Update details/emergency contact/status |
| POST | `/trips/:tripId/participants/:id/check-in` | Mark checked in |
| POST | `/trips/:tripId/participants/:id/check-out` | Mark checked out |
| DELETE | `/trips/:tripId/participants/:id` | Remove participant |
| POST | `/trips/:tripId/participants/:id/rsvp` | Participant-facing RSVP (confirm/decline), auth as self |

## 10. Maps & Route Planning

| Method | Path | Description |
|---|---|---|
| GET | `/maps/geocode?address=` | Server-proxied geocoding (cached in Redis) |
| GET | `/maps/places/search?query=&near=` | Places search for attraction/restaurant lookup |
| GET | `/trips/:tripId/route?date=2026-08-01` | Ordered stops for a day → Directions API → polyline + legs (distance/duration) |
| POST | `/trips/:tripId/route/optimize` | Given a day's items, return suggested visiting order (waypoint optimization) |
| GET | `/maps/nearby?lat=&lng=&type=attraction` | Nearby POI suggestions for the itinerary builder's "add activity" panel |

All Maps endpoints are server-proxied (never call Google directly from the
browser for anything billed) so the API key stays server-side and results
are cached.

## 11. AI Trip Planner

| Method | Path | Description |
|---|---|---|
| POST | `/ai/planner/generate` | `{ destination, budgetMinor, currency, days, interests[] }` → enqueues job, returns `requestId` (202 Accepted) |
| GET | `/ai/planner/requests/:requestId` | Poll status/result (`PENDING` \| `COMPLETED` \| `FAILED`) |
| POST | `/ai/planner/requests/:requestId/apply` | Materialize the AI suggestion into a real Trip + ItineraryDays/Items |

Generation is async (job queue) because LLM calls take several seconds —
the frontend polls or subscribes via WebSocket `ai:request:completed`.
See `07-ai-architecture.md`.

## 12. Documents

| Method | Path | Description |
|---|---|---|
| POST | `/trips/:tripId/documents/generate` | `{ type: "ITINERARY_PDF" \| "PARTICIPANT_LIST" \| "BUDGET_REPORT" \| "TRIP_SUMMARY" }` → enqueues job |
| GET | `/trips/:tripId/documents` | List generated documents with signed download URLs |
| GET | `/documents/:id/download` | Redirect to signed S3 URL (short TTL) |

## 13. Health & Ops

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Liveness |
| GET | `/health/db` | DB connectivity |
| GET | `/health/redis` | Redis connectivity |

## 14. Standard Response Envelope

Single resource:
```json
{ "data": { "id": "...", "...": "..." } }
```
Collection:
```json
{ "data": [ ... ], "nextCursor": "eyJpZCI6Ii4uLiJ9" }
```

## 15. Versioning & Deprecation

URL-prefixed (`/v1`). Breaking changes ship as `/v2` with both versions
served concurrently for a documented deprecation window (min. 90 days for
paying agencies) — enforced by having controllers per version share the
same service layer, only DTOs differ.
