FROM node:24-slim AS base
WORKDIR /app
ENV NODE_ENV=production

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/adapters-playstation/package.json packages/adapters-playstation/package.json
COPY packages/adapters-nature/package.json packages/adapters-nature/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
RUN npm ci

FROM deps AS build
ENV RESERVE_STANDALONE=true
COPY tsconfig.base.json tsconfig.typecheck.json ./
COPY packages ./packages
COPY apps ./apps
COPY scripts ./scripts
RUN npm run build

FROM base AS web
WORKDIR /app
RUN mkdir -p /app/data
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV RESERVE_DB_PATH=/app/data/reserve.db
EXPOSE 3000
CMD ["node", "apps/web/server.js"]

FROM base AS worker
WORKDIR /app
RUN mkdir -p /app/data
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/apps/worker ./apps/worker
ENV RESERVE_DB_PATH=/app/data/reserve.db
CMD ["node", "apps/worker/dist/index.js"]
