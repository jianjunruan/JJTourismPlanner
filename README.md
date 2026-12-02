# Tourism Planning System

A production-ready, multi-tenant SaaS platform for trip organizers to plan
and manage multi-day group itineraries — replacing spreadsheet-based
planning with a structured, collaborative tool.

## 🌐 GitHub Pages + Supabase 版（现在使用的版本）

`site/` 是一个不需要服务器的静态网站，放在 GitHub Pages 上，账号和数据存在 Supabase
（和 HappyVillageBoardGame 同样的做法）。

- 注册 / 登录后才能看到分享给自己的旅游计划
- 管理员设置账户分组（管理、领队、导游、用户、家属、访客、待审核……可自己增加）并改动用户分组
- 每个计划可以按分组、按单个用户设置「允许 / 禁止」查看，两者可以同时使用
- 「管理」创建计划和行程；「领队」修改被分配的计划里的行程；登录用户在每个行程段里留言提意见
- 界面可以切换中文 / English（`site/js/i18n.js`）

| 文件 | 作用 |
|---|---|
| [`site/`](site/) | 网站（`index.html`、`js/app.js`、`js/config.js`、`css/style.css`） |
| [`supabase/schema.sql`](supabase/schema.sql) | 数据库表和权限规则，在 Supabase SQL Editor 运行 |
| [`docs/SUPABASE.md`](docs/SUPABASE.md) | **设置步骤和使用说明** |
| [`.github/workflows/pages.yml`](.github/workflows/pages.yml) | 推送后自动发布 `site/` 到 GitHub Pages |
| [`.github/workflows/keep-supabase-awake.yml`](.github/workflows/keep-supabase-awake.yml) | 每 3 天唤醒一次，防止免费 Supabase 被暂停 |

本地预览：`cd site && python3 -m http.server 8000`，打开 http://localhost:8000 。

下面是另一套全栈版本（Next.js + NestJS）的说明，GitHub Pages 版不依赖它。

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
