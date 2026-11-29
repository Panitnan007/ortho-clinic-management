# API image: builds the NestJS app, then on start applies migrations, seeds demo data (idempotent) and runs.
FROM node:24-slim

# Prisma's query engine needs OpenSSL on Debian slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# prisma.config.ts reads DATABASE_URL even for generate; a placeholder is enough at build time
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npx prisma generate && npm run build

ENV NODE_ENV=production PORT=3000
EXPOSE 3000

# migrate deploy only applies pending migrations (never drops data); the seed skips what already exists
CMD ["sh", "-c", "npx prisma migrate deploy && npm run db:seed && node dist/main.js"]
