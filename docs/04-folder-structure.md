# Repository & Folder Structure

Monorepo (npm/pnpm workspaces), single git repo, deployed as three Docker
images (`web`, `api`, `worker` — `worker` reuses the `api` image with a
different start command).

```
tourism-planner/
├── apps/
│   ├── api/                        # NestJS backend
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   ├── src/
│   │   │   ├── main.ts             # bootstrap (HTTP)
│   │   │   ├── worker.ts           # bootstrap (BullMQ worker process)
│   │   │   ├── app.module.ts
│   │   │   ├── common/
│   │   │   │   ├── decorators/     # @CurrentUser, @Roles
│   │   │   │   ├── filters/        # HttpExceptionFilter
│   │   │   │   ├── guards/         # JwtAuthGuard, RolesGuard, TenantScopeGuard
│   │   │   │   ├── interceptors/   # logging, response envelope
│   │   │   │   ├── pipes/
│   │   │   │   └── utils/          # money.ts, dates.ts
│   │   │   ├── config/             # env validation (zod/joi), typed config service
│   │   │   ├── database/
│   │   │   │   └── prisma.service.ts
│   │   │   ├── modules/
│   │   │   │   ├── auth/
│   │   │   │   │   ├── strategies/ # jwt.strategy.ts, google.strategy.ts, facebook.strategy.ts
│   │   │   │   │   ├── auth.controller.ts
│   │   │   │   │   ├── auth.service.ts
│   │   │   │   │   └── dto/
│   │   │   │   ├── users/
│   │   │   │   ├── agencies/
│   │   │   │   ├── trips/
│   │   │   │   ├── itinerary/
│   │   │   │   │   ├── itinerary.controller.ts
│   │   │   │   │   ├── itinerary.service.ts
│   │   │   │   │   ├── itinerary.gateway.ts   # WebSocket gateway
│   │   │   │   │   └── dto/
│   │   │   │   ├── budget/
│   │   │   │   ├── transportation/
│   │   │   │   ├── accommodation/
│   │   │   │   ├── participants/
│   │   │   │   ├── maps/
│   │   │   │   │   └── providers/google-maps.provider.ts
│   │   │   │   ├── ai-planner/
│   │   │   │   │   ├── ai-planner.controller.ts
│   │   │   │   │   ├── ai-planner.service.ts
│   │   │   │   │   ├── ai-planner.processor.ts  # BullMQ processor
│   │   │   │   │   └── providers/llm.provider.ts
│   │   │   │   ├── documents/
│   │   │   │   │   ├── documents.controller.ts
│   │   │   │   │   ├── documents.processor.ts
│   │   │   │   │   └── templates/  # PDF templates (React-PDF or Puppeteer/HTML)
│   │   │   │   ├── notifications/
│   │   │   │   └── health/
│   │   │   └── queue/               # BullMQ queue registration module
│   │   ├── test/
│   │   ├── Dockerfile
│   │   ├── nest-cli.json
│   │   ├── tsconfig.json
│   │   └── package.json
│   │
│   └── web/                        # Next.js frontend
│       ├── src/
│       │   ├── app/
│       │   │   ├── (marketing)/            # public landing pages
│       │   │   ├── (auth)/login, register  # auth pages
│       │   │   ├── (dashboard)/
│       │   │   │   ├── trips/
│       │   │   │   │   ├── page.tsx            # trip list
│       │   │   │   │   └── [tripId]/
│       │   │   │   │       ├── page.tsx        # trip overview
│       │   │   │   │       ├── itinerary/      # drag-drop builder + timeline + calendar view
│       │   │   │   │       ├── budget/
│       │   │   │   │       ├── transportation/
│       │   │   │   │       ├── accommodation/
│       │   │   │   │       ├── participants/
│       │   │   │   │       ├── map/
│       │   │   │   │       └── documents/
│       │   │   │   ├── ai-planner/
│       │   │   │   └── settings/
│       │   │   ├── share/[shareToken]/     # public read-only trip view
│       │   │   └── api/                    # Next.js route handlers (BFF glue only)
│       │   ├── components/
│       │   │   ├── ui/                     # shadcn/ui primitives
│       │   │   ├── itinerary/              # DayColumn, ItemCard, Timeline, DragDropBoard
│       │   │   ├── budget/                 # BudgetSummaryCard, CategoryBreakdownChart
│       │   │   ├── maps/                   # MapView, RoutePreview
│       │   │   └── layout/                 # Shell, Sidebar, TopNav
│       │   ├── hooks/                      # useTrip, useItinerary, useWebSocket
│       │   ├── lib/
│       │   │   ├── api-client.ts           # typed fetch wrapper
│       │   │   ├── auth.ts
│       │   │   └── query-client.ts         # TanStack Query setup
│       │   ├── stores/                     # zustand stores (drag state, builder UI state)
│       │   ├── types/                      # shared frontend types (mirrors packages/shared)
│       │   └── styles/
│       ├── public/
│       │   ├── manifest.json               # PWA manifest
│       │   └── icons/
│       ├── next.config.js
│       ├── Dockerfile
│       └── package.json
│
├── packages/
│   └── shared/                     # types & zod schemas shared between api/web
│       ├── src/
│       │   ├── types/               # Trip, ItineraryItem, Budget... (mirrors Prisma models)
│       │   ├── schemas/             # zod validation schemas reused by DTOs + frontend forms
│       │   └── constants/           # enums, activity type → color map
│       └── package.json
│
├── infra/
│   ├── docker/
│   │   ├── docker-compose.yml
│   │   ├── docker-compose.prod.yml
│   │   └── .env.example
│   ├── nginx/
│   │   ├── nginx.conf
│   │   └── conf.d/tourism-planner.conf
│   └── lightsail/
│       ├── deploy.sh
│       └── setup-instance.sh
│
├── docs/                            # this design documentation
├── .github/workflows/ci.yml
├── package.json                     # workspace root
├── pnpm-workspace.yaml
└── README.md
```

## Rationale

- **`packages/shared`** eliminates drift between backend DTOs and frontend
  form types — both import the same zod schema, so a budget field rename is
  a single-file change instead of two out-of-sync copies.
- **`apps/api/src/modules/*`** each module is self-contained
  (controller/service/dto/tests) so it can be extracted into its own
  deployable service later (the AI Planner and Documents modules are the
  most likely first candidates, since they're already queue-driven and
  stateless relative to the rest of the API).
- **One Nest codebase, two entrypoints** (`main.ts` for HTTP, `worker.ts`
  for the BullMQ consumer) avoids duplicating business logic across a
  separate worker repo, while still letting them scale and deploy as
  independent containers.
