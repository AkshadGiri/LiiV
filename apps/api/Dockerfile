# Build from the repository root: docker build -f apps/api/Dockerfile -t liiv-api .
FROM node:24-bookworm-slim AS base
WORKDIR /app
# Prisma needs OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/config packages/config
COPY prisma prisma

FROM base AS build
RUN npm ci -w @liiv/api -w @liiv/shared --include-workspace-root && npx prisma generate
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build:shared && npm run build -w @liiv/api

FROM base AS run
ENV NODE_ENV=production
RUN npm ci --omit=dev -w @liiv/api -w @liiv/shared --include-workspace-root \
  && npx prisma generate && npm cache clean --force
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/api/dist apps/api/dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=6 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.API_PORT ?? 4000}/api/health/live`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "apps/api/dist/main.js"]
