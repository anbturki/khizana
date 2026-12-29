# syntax=docker/dockerfile:1
FROM oven/bun:1.4.2 AS source
WORKDIR /app
COPY --parents package.json bun.lock bunfig.toml apps/*/package.json packages/*/package.json ./
RUN bun install --frozen-lockfile --ignore-scripts
COPY . .

FROM source AS api-build
WORKDIR /app/apps/backend
RUN bun build --target=bun --splitting --root=/app --outdir=/out/dist \
    src/main.ts src/scripts/sign-in-link.ts src/scripts/check-connection.ts \
    src/scripts/telegram-set-webhook.ts ../../packages/db/src/scripts/migrate.ts

FROM source AS web-build
WORKDIR /app/apps/client
# The one address the web server needs at build time: the api service inside the compose network.
ENV API_INTERNAL_URL=http://api:3961 NEXT_TELEMETRY_DISABLED=1
RUN bunx next build

FROM oven/bun:1.4.2-alpine AS api
LABEL org.opencontainers.image.source="https://github.com/anbturki/khizana" \
      org.opencontainers.image.licenses="Apache-2.0"
WORKDIR /app
COPY --from=api-build /out/dist ./dist
COPY --from=source /app/packages/db/drizzle ./drizzle
COPY LICENSE NOTICE THIRD_PARTY_NOTICES.md ./
RUN mkdir -p /data/files && chown -R bun:bun /data
ENV NODE_ENV=production PORT=3961 STORAGE_DIR=/data/files MIGRATIONS_DIR=/app/drizzle
USER bun
EXPOSE 3961
HEALTHCHECK --interval=5s --timeout=3s --start-period=20s --retries=10 \
  CMD wget -q -O /dev/null http://127.0.0.1:3961/api/healthz || exit 1
CMD ["bun", "dist/apps/backend/src/main.js"]

FROM node:24-alpine AS web
LABEL org.opencontainers.image.source="https://github.com/anbturki/khizana" \
      org.opencontainers.image.licenses="Apache-2.0"
WORKDIR /app
COPY --from=web-build /app/apps/client/.next/standalone ./
COPY --from=web-build /app/apps/client/.next/static ./apps/client/.next/static
COPY --from=web-build /app/apps/client/public ./apps/client/public
COPY LICENSE NOTICE THIRD_PARTY_NOTICES.md ./
ENV NODE_ENV=production PORT=3960 HOSTNAME=0.0.0.0 API_INTERNAL_URL=http://api:3961 NEXT_TELEMETRY_DISABLED=1
USER node
EXPOSE 3960
HEALTHCHECK --interval=5s --timeout=3s --start-period=20s --retries=10 \
  CMD wget -q -O /dev/null http://127.0.0.1:3960/icons/icon.svg || exit 1
CMD ["node", "apps/client/server.js"]
