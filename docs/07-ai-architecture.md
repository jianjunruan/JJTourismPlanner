# AI Trip Planner — Recommendation Architecture

## 1. Goal

Given `{ destination, budgetMinor, currency, days, interests[] }`, produce a
day-by-day draft itinerary (activities, meals, attractions, rough routing,
estimated costs) that's good enough to be a starting point an organizer
edits — not a fully autonomous booking agent. The output must be reviewable
before it touches real data (it never writes directly to a `Trip`; the
organizer explicitly applies it).

## 2. Why Retrieval-Grounded, Not Pure LLM Generation

An LLM asked to "list attractions in Bali" will hallucinate plausible-sounding
but wrong names, hours, and prices. The planner grounds generation in real
data before asking the LLM to compose:

1. **Ground:** call Google Places (Text Search + Details) for the destination
   filtered by interest categories (e.g. `interests: ["beach", "culture"]` →
   place types `tourist_attraction`, `museum`, `natural_feature`) to get a
   candidate pool of real, currently-open places with ratings, price level,
   and coordinates.
2. **Compose:** pass that candidate pool — not open-ended world knowledge —
   to the LLM with a structured prompt asking it to *select and sequence*
   from the provided list into a day-by-day plan within budget, plus write
   short human-readable blurbs. The model is doing itinerary *composition*
   and *reasoning about pacing/budget*, not *fact recall*.
3. **Validate:** the LLM's output is required to be structured JSON
   (function-calling / tool-call style output) referencing place IDs from
   the candidate pool by ID, not free text — so referenced places are
   guaranteed real. A schema validation pass (zod) rejects/retries malformed
   output.

This keeps hallucination risk to "bad pacing/budget suggestion" (low
stakes, human reviews before applying) rather than "invented restaurant
that doesn't exist" (high stakes, erodes trust immediately).

## 3. Pipeline

```
POST /ai/planner/generate
        │
        ▼
┌───────────────────────┐
│ 1. Normalize + hash    │  destination, budget, days, interests → inputHash
│    input                │  check Redis/DB cache by hash first
└──────────┬─────────────┘
           │ cache miss
           ▼
┌───────────────────────┐
│ 2. Enqueue BullMQ job   │  AiSuggestionRequest row created, status=PENDING
│    → 202 + requestId    │  response returned to client immediately
└──────────┬─────────────┘
           │ (worker process, async)
           ▼
┌───────────────────────┐
│ 3. Ground: Places API   │  candidate pool per interest category,
│    (cached 7d in Redis) │  filtered by budget-appropriate price_level
└──────────┬─────────────┘
           ▼
┌───────────────────────┐
│ 4. Compose: LLM call    │  structured-output prompt: candidate pool +
│    (tool-call/JSON mode)│  constraints (days, budget, pacing rules) →
│                          │  day-by-day plan referencing place IDs
└──────────┬─────────────┘
           ▼
┌───────────────────────┐
│ 5. Validate + price     │  zod-validate JSON shape; attach estimated
│    estimate              │  costs per item using price_level heuristics
│                          │  + category averages; sum to budget check
└──────────┬─────────────┘
           ▼
┌───────────────────────┐
│ 6. Persist result       │  AiSuggestionRequest.resultJson + status=COMPLETED
│                          │  cache by inputHash (30d TTL)
└──────────┬─────────────┘
           ▼
   WebSocket `ai:request:completed` → frontend renders draft
           │
           ▼ (organizer clicks "Apply")
┌───────────────────────┐
│ 7. Materialize          │  POST /ai/planner/requests/:id/apply →
│                          │  creates real Trip + ItineraryDays + Items
│                          │  from resultJson, tagged with source=AI_GENERATED
└───────────────────────┘
```

## 4. Prompt Contract (composition step)

The LLM receives:
- System instructions: role (trip planning assistant), hard constraints
  (must only reference `placeId`s from the provided list; must stay within
  budget ± a stated tolerance; must respect realistic pacing — no more than
  ~4 timed activities per day; meals must be spaced ~4-6h apart).
- User content: destination, day count, budget, interests, and the
  candidate place pool (id, name, category, rating, price_level, lat/lng).
- Requested output: JSON matching a fixed schema — `days[]` →
  `items[]` → `{ placeId | null, type, title, suggestedTime, durationMinutes,
  estimatedCostMinor, rationale }`. `placeId: null` is allowed only for
  generic items with no specific venue (e.g. "free time", "travel between
  cities") — anything claiming a real venue must carry a valid `placeId`.

Output is requested via the provider's structured-output/tool-calling mode
(not "please output JSON" in free text) so parsing is reliable.

## 5. Provider Abstraction

`modules/ai-planner/providers/llm.provider.ts` defines an `LlmProvider`
interface (`generateItinerary(prompt): Promise<StructuredResult>`) with a
concrete implementation behind an env-configured provider choice
(Anthropic Claude or OpenAI, both support structured/tool-call output) —
swapping providers or A/B testing prompt versions doesn't touch the
pipeline code. Model choice defaults to a fast, cost-efficient tier
(itinerary composition doesn't need the largest model) with a fallback to a
stronger model on validation failure/retry.

## 6. Cost & Caching Controls

- Redis-cached Places lookups (7-day TTL) avoid re-billing Google for the
  same destination/category repeatedly.
- `inputHash`-keyed result cache (30-day TTL) means two organizers planning
  a similar "Bali, 5 days, $2000, beach+culture" trip share one LLM call.
- Per-agency daily/monthly generation quota enforced in the service layer
  (ties into the Future SaaS billing-tier feature) to bound worst-case LLM
  spend.
- Worker retries the LLM call once on schema-validation failure before
  marking the request `FAILED` with a user-facing "couldn't generate,
  please try again" — never silently returns malformed data.

## 7. Failure Modes & UX

| Failure | Handling |
|---|---|
| Places API returns too few candidates (obscure destination) | Widen search radius/category once; if still sparse, proceed with fewer items and flag `"limitedData": true` in the result so the UI can show a disclaimer |
| LLM output fails schema validation twice | Mark `FAILED`, surface a retry button; log the raw output for prompt-quality review |
| Budget infeasible (e.g. $50 for 7 days in Tokyo) | LLM instructed to return a `budgetWarning` field with a realistic minimum instead of forcing a plan that silently ignores the budget |
| Applied trip needs edits | It's just a normal Trip after materializing — no special "AI trip" edit restrictions; `source=AI_GENERATED` is metadata only, for analytics on adoption |

## 8. Future Extension

Once usage data exists, this is the natural point to add a lightweight
feedback loop: track which AI-suggested items organizers keep vs. delete
after applying, and feed that back into candidate ranking (not model
fine-tuning at first — simpler re-ranking heuristics on the Places
candidate pool go a long way before fine-tuning is justified).
