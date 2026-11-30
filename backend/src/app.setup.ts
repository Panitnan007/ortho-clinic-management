import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaExceptionFilter } from './common/prisma-exception.filter.js';
import { thaiValidationPipe } from './common/validation.js';
import { ThaiHttpExceptionFilter } from './common/thai-http.filter.js';
import { sessionCookieAsBearer } from './auth/session-cookie.js';

/**
 * Everything main.ts sets on the app besides listening: shared with the e2e tests, so they exercise
 * the same prefix, cookie handling, validation and error filters as production.
 */
export function configureApp(app: NestExpressApplication): void {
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
}
