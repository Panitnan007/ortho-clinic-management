import 'dotenv/config';
// Must run before AppModule is imported: the auth module reads JWT_SECRET when its file is evaluated
import './common/secrets.js';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { PrismaExceptionFilter } from './common/prisma-exception.filter.js';
import { thaiValidationPipe } from './common/validation.js';
import { ThaiHttpExceptionFilter } from './common/thai-http.filter.js';
import { setupSwagger } from './common/swagger.js';
import { sessionCookieAsBearer } from './auth/session-cookie.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Behind a reverse proxy (nginx in docker-compose) read the client IP from X-Forwarded-For, so sign-in
  // limits apply per user, not to the proxy. Off by default: without a proxy that header could be forged.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

  app.setGlobalPrefix('api');
  // credentials: the web app's session cookie (Live Server on another port is still the same site)
  app.enableCors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true, credentials: true });
  app.use(sessionCookieAsBearer);
  // Same options as before (whitelist, reject unknown fields, transform), with Thai error messages
  app.useGlobalPipes(thaiValidationPipe());
  // Prisma errors (unique, overlap, not found) and framework HTTP errors both answer in Thai
  app.useGlobalFilters(new ThaiHttpExceptionFilter(), new PrismaExceptionFilter());

  // Swagger UI at /api/docs, JSON at /api/docs-json (see common/swagger.ts)
  setupSwagger(app);

  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
