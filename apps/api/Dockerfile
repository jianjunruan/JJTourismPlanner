# Multi-stage build: compile TypeScript, then ship a slim runtime image with
# only production deps + compiled output. Built from the monorepo root so it
# can access packages/shared.

FROM node:20-alpine AS base
WORKDIR /workspace
RUN corepack enable

FROM base AS deps
COPY package.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm install

FROM deps AS build
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build --workspace=packages/shared
RUN npx prisma generate --schema=apps/api/prisma/schema.prisma
RUN npm run build --workspace=apps/api

FROM base AS runtime
ENV NODE_ENV=production
WORKDIR /workspace
COPY package.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm install --omit=dev
COPY --from=build /workspace/packages/shared/dist packages/shared/dist
COPY --from=build /workspace/apps/api/dist apps/api/dist
COPY --from=build /workspace/apps/api/prisma apps/api/prisma
COPY --from=build /workspace/apps/api/node_modules/.prisma apps/api/node_modules/.prisma
RUN addgroup -S app && adduser -S app -G app
USER app
WORKDIR /workspace/apps/api
EXPOSE 4000
CMD ["node", "dist/main.js"]
