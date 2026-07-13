# Tourism Planning System

A production-ready, multi-tenant SaaS platform for trip organizers to plan
and manage multi-day group itineraries — replacing spreadsheet-based
planning with a structured, collaborative tool.

## Stack

Next.js + TypeScript + TailwindCSS + shadcn/ui · NestJS · PostgreSQL ·
Redis · S3-compatible storage · JWT auth · Google Maps API · Docker + Nginx
on AWS Lightsail.

## Documentation

| # | Doc | Covers |
|---|---|---|
| 1 | [Architecture](docs/01-architecture.md) | System design, components, multi-tenancy, security, scalability path |
| 2 | [Database](docs/02-database.md) | ERD + schema rationale (schema itself: [`apps/api/prisma/schema.prisma`](apps/api/prisma/schema.prisma)) |
| 3 | [API Design](docs/03-api-design.md) | REST endpoints per module, conventions, WebSocket events |
| 4 | [Folder Structure](docs/04-folder-structure.md) | Monorepo layout and rationale |
| 5 | [UX: Wireframes & Flows](docs/05-ux-wireframes-flows.md) | Screen inventory, layout sketches, user flow diagrams |
| — | [Itinerary Builder mockup](docs/wireframes/itinerary-builder.html) | Interactive HTML wireframe of the core screen |
| 6 | [Roadmap & Scope](docs/06-roadmap-mvp-future-saas.md) | Build phases, MVP scope, future SaaS features |
| 7 | [AI Architecture](docs/07-ai-architecture.md) | AI Trip Planner pipeline: grounding, prompt contract, caching |
| 8 | [Deployment Guide](docs/08-deployment-guide.md) | Docker topology + AWS Lightsail setup, CI, backups |

## Repository Layout

```
apps/api/     NestJS backend (REST + WebSocket + BullMQ worker)
apps/web/     Next.js frontend (PWA)
packages/shared/  Types & zod schemas shared between api and web
infra/        Docker, Nginx, Lightsail deployment scripts
docs/         Architecture & design documentation (this index)
```

## Getting Started (local dev)

```bash
cp infra/docker/.env.example infra/docker/.env   # fill in secrets
docker compose -f infra/docker/docker-compose.yml up --build
```

See [docs/08-deployment-guide.md](docs/08-deployment-guide.md) for production
deployment.
