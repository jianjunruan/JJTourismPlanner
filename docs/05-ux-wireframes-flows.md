# UI Wireframes & User Flows

An interactive HTML mockup of the Itinerary Builder (the centerpiece screen)
is at `docs/wireframes/itinerary-builder.html` — open it in a browser.
Below are layout sketches for the other core screens and the primary user
flows through the product.

## 1. Screen Inventory

| Screen | Route | Purpose |
|---|---|---|
| Trip List (Dashboard) | `/trips` | All trips for the organizer/agency, status filters, search, "New Trip" |
| Trip Overview | `/trips/:id` | Summary cards (dates, budget, participants, days), quick links to sub-modules |
| Itinerary Builder | `/trips/:id/itinerary` | Drag-and-drop multi-day timeline + calendar view toggle |
| Budget Dashboard | `/trips/:id/budget` | Totals, per-person cost, category breakdown chart, line items table |
| Transportation | `/trips/:id/transportation` | Bookings list, vehicle/driver assignment |
| Accommodation | `/trips/:id/accommodation` | Bookings list, room grid, roommate assignment |
| Participants | `/trips/:id/participants` | Table + RSVP status, bulk invite, emergency contacts |
| Map & Routes | `/trips/:id/map` | Day-by-day route on Google Map, distance/time, nearby attractions panel |
| AI Trip Planner | `/ai-planner` | Wizard: destination/budget/days/interests → generated draft itinerary |
| Documents | `/trips/:id/documents` | Generate/download PDFs |
| Public Share View | `/share/:token` | Read-only itinerary for participants without accounts |

## 2. Trip List

```
┌────────────────────────────────────────────────────────────────┐
│ TourismPlanner        Trips   AI Planner   Settings    [Avatar] │
├────────────────────────────────────────────────────────────────┤
│  My Trips                                    [ + New Trip ]     │
│  [Search...........]  [Status: All ▾]  [Sort: Start Date ▾]     │
│                                                                    │
│  ┌───────────────┐ ┌───────────────┐ ┌───────────────┐          │
│  │ [cover image]  │ │ [cover image]  │ │ [cover image]  │          │
│  │ Bali Group Trip│ │ Korea Winter   │ │ Phuket Family  │          │
│  │ Aug 1–5 · 24pax│ │ Dec 10–17·12px │ │ Sep 3–7 · 8pax │          │
│  │ ● Planning     │ │ ● Confirmed    │ │ ● Draft        │          │
│  └───────────────┘ └───────────────┘ └───────────────┘          │
└────────────────────────────────────────────────────────────────┘
```

## 3. Trip Overview

```
┌────────────────────────────────────────────────────────────────┐
│ ← Trips     Bali Group Trip                    [Edit] [Share]   │
│             Aug 1–5, 2026 · Bali, Indonesia · ● Planning         │
├───────────┬───────────┬───────────┬────────────────────────────┤
│ Days: 5    │ Budget     │ Participants│ Progress                 │
│            │ $46,200 /  │ 18 confirmed│ ▓▓▓▓▓▓▓░░░  70% planned   │
│            │ $50,000    │ / 24 invited│                           │
├───────────┴───────────┴───────────┴────────────────────────────┤
│ [Itinerary] [Budget] [Transportation] [Accommodation]            │
│ [Participants] [Map] [Documents]                                 │
│                                                                    │
│  Day-by-day preview list (click through to full builder) ...     │
└────────────────────────────────────────────────────────────────┘
```

## 4. Itinerary Builder (see interactive mockup for full detail)

```
┌────────────────────────────────────────────────────────────────┐
│ Itinerary        [Timeline] [Calendar]      [+ Add Activity]     │
├───────────┬───────────┬───────────┬───────────┬─────────────────┤
│ Day 1      │ Day 2      │ Day 3      │ Day 4      │ Day 5           │
│ Aug 1      │ Aug 2      │ Aug 3      │ Aug 4      │ Aug 5           │
├───────────┼───────────┼───────────┼───────────┼─────────────────┤
│ 09:00      │ 08:00      │ 08:00      │ 09:00      │ 08:00           │
│ ▌Meet MRT  │ ▌Breakfast │ ▌Breakfast │ ▌Breakfast │ ▌Checkout       │
│ [Travel]   │ [Meal]     │ [Meal]     │ [Meal]     │ [Note]          │
│            │            │            │            │                 │
│ 09:30      │ 10:00      │ 09:00      │ 10:00      │ 11:00           │
│ ▌Travel to │ ▌Attraction│ ▌Water     │ ▌Free /    │ ▌Lunch          │
│  dest.     │  Visit     │  Sports    │  Shopping  │ [Meal]          │
│ [Travel]   │[Attraction]│[Activity]  │[Shopping]  │                 │
│            │            │            │            │                 │
│ 12:30      │ 13:00      │ 12:30      │ 19:00      │ 14:00           │
│ ▌Lunch     │ ▌Lunch     │ ▌Lunch     │ ▌Farewell  │ ▌Return Trip    │
│ [Meal]     │ [Meal]     │ [Meal]     │  Dinner    │ [Travel]        │
│  ...       │  ...       │  ...       │ [Meal]     │                 │
│            │            │            │            │                 │
│ (each card is draggable — drop onto another day/time slot;       │
│  color strip = activity type; click card → detail drawer with    │
│  cost, location, map link, notes, status)                        │
└────────────────────────────────────────────────────────────────┘
```

Color coding (also drives the `colorTag`/`type` default palette):
Travel = blue, Meal = amber, Attraction = purple, Accommodation = green,
Shopping = pink, Entertainment = indigo, Activity = teal, Note = gray.

## 5. Budget Dashboard

```
┌────────────────────────────────────────────────────────────────┐
│ Budget                                    [Set Total Budget]     │
├────────────────────────────────────────────────────────────────┤
│  Total Budget   Estimated     Actual Spent   Remaining           │
│  $50,000        $46,200       $21,050        $28,950             │
│                                                                    │
│  Per Person Estimated: $1,925          [Currency: USD ▾]         │
│                                                                    │
│  ┌─ Category Breakdown ──────────────┐  ┌─ Cost Trend ─────────┐ │
│  │ Accommodation  ▓▓▓▓▓▓▓░░ $18,000  │  │  (line chart, planned │ │
│  │ Transportation ▓▓▓▓░░░░░ $12,500  │  │   vs actual over days)│ │
│  │ Meals          ▓▓▓░░░░░░  $8,200  │  └───────────────────────┘ │
│  │ Attractions    ▓▓░░░░░░░  $5,500  │                             │
│  │ Misc           ▓░░░░░░░░  $2,000  │                             │
│  └────────────────────────────────────┘                             │
│                                                                    │
│  Line Items Table: [Search] [Filter: Category ▾]                 │
│  Item              Category        Est.      Actual    Status    │
│  Go Kart Activity   Attractions    $600      $650      Paid       │
│  ...                                                               │
└────────────────────────────────────────────────────────────────┘
```

## 6. Participants

```
┌────────────────────────────────────────────────────────────────┐
│ Participants (18/24 confirmed)      [Bulk Invite] [+ Add]        │
│ [Search] [Status: All ▾]                                          │
│  Name          Status      Room        Vehicle     Emerg. Contact │
│  Jane Tan       Confirmed   Rm 101      Van A        John Tan     │
│  Mike Lee       Invited     —           —            —            │
│  ...                                                               │
│  (row click → detail drawer: dietary notes, paid/owed amount,     │
│   check-in/out timestamps, RSVP link resend)                      │
└────────────────────────────────────────────────────────────────┘
```

## 7. AI Trip Planner Wizard

```
Step 1: Destination + Dates    →  Step 2: Budget + Currency
Step 3: Interests (multi-chip:
  Food, Culture, Adventure,       →  Step 4: Reviewing... (loading,
  Beach, Shopping, Nightlife,        polls /ai/planner/requests/:id)
  Nature, Family-friendly)
                                  →  Step 5: Generated draft — day-by-
                                     day cards with suggested activities,
                                     estimated cost per item, [Apply to
                                     New Trip] or [Regenerate] or
                                     [Edit before applying]
```

## 8. User Flows

### 8.1 Organizer Onboarding → First Trip

```mermaid
flowchart TD
    A[Sign up] --> B{Auth method}
    B -->|Email/Password| C[Verify email]
    B -->|Google/Facebook| D[OAuth consent]
    C --> E[Create profile: name, role]
    D --> E
    E --> F[Empty Trip List + CTA]
    F --> G[New Trip form: name, destination, dates, cover image]
    G --> H[Trip created, days auto-generated from date range]
    H --> I[Redirect to Itinerary Builder]
```

### 8.2 Building an Itinerary Day

```mermaid
flowchart TD
    A[Open Itinerary Builder] --> B[Click + Add Activity on a day]
    B --> C[Quick-add drawer: type, title, time, cost, location]
    C --> D{Need a place?}
    D -->|Yes| E[Search Google Places inline] --> F[Autofill location + map link]
    D -->|No| G[Manual entry]
    F --> H[Save item]
    G --> H
    H --> I[Item appears on timeline, WebSocket broadcasts to collaborators]
    I --> J{Reorder needed?}
    J -->|Drag to new slot/day| K[PATCH reorder, optimistic UI]
    J -->|No| L[Done]
```

### 8.3 Participant Invite → RSVP → Check-in

```mermaid
flowchart TD
    A[Organizer bulk-invites via email list/CSV] --> B[Participant record created, status=INVITED]
    B --> C[Invite email sent with RSVP link]
    C --> D{Has account?}
    D -->|No| E[Guest RSVP page: confirm/decline, no login]
    D -->|Yes| F[Login, RSVP from participant dashboard]
    E --> G[Status → CONFIRMED/DECLINED]
    F --> G
    G --> H[Organizer assigns room + vehicle]
    H --> I[Day-of: organizer marks CHECKED_IN]
```

### 8.4 AI-Assisted Trip Creation

```mermaid
flowchart TD
    A[Open AI Trip Planner] --> B[Fill destination, budget, days, interests]
    B --> C[POST /ai/planner/generate → 202 + requestId]
    C --> D[Worker calls LLM provider + Places API for grounding]
    D --> E[Result cached by inputHash, saved to AiSuggestionRequest]
    E --> F[Frontend polls/subscribes → renders draft itinerary]
    F --> G{Organizer reviews}
    G -->|Apply| H[POST /apply → creates Trip + Days + Items]
    G -->|Regenerate| B
    H --> I[Redirect to Itinerary Builder to refine]
```

### 8.5 Document Export

```mermaid
flowchart TD
    A[Documents tab] --> B[Select type: Itinerary PDF / Participant List / Budget Report / Summary]
    B --> C[POST /documents/generate → enqueued]
    C --> D[Worker renders HTML template → Puppeteer → PDF → uploads to S3]
    D --> E[Document row created with signed URL]
    E --> F[WebSocket/poll notifies frontend → Download button enabled]
```
