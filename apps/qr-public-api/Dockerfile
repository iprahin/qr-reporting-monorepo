FROM node:22-slim AS base

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable

WORKDIR /app


FROM base AS deps

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

COPY libs/contracts/package.json libs/contracts/package.json
COPY libs/database/package.json libs/database/package.json

RUN pnpm install --frozen-lockfile


FROM deps AS builder

COPY . .

ENV DATABASE_URL="postgresql://app:app@postgres:5432/rental_crm?schema=public"

RUN pnpm prisma:generate
RUN pnpm build:api


FROM deps AS migrator

COPY . .

ENV DATABASE_URL="postgresql://app:app@postgres:5432/rental_crm?schema=public"

CMD ["pnpm", "prisma:migrate:deploy"]


FROM base AS runner

ENV NODE_ENV="production"

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

COPY libs/contracts/package.json libs/contracts/package.json
COPY libs/database/package.json libs/database/package.json

RUN pnpm install --prod --frozen-lockfile

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/generated ./generated
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts

EXPOSE 3000

CMD ["node", "dist/apps/qr-public-api/main.js"]