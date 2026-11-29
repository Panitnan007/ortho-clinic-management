import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { PrismaExceptionFilter } from './common/prisma-exception.filter.js';
import { thaiValidationPipe } from './common/validation.js';
import { ThaiHttpExceptionFilter } from './common/thai-http.filter.js';
import { setupSwagger } from './common/swagger.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');
  app.enableCors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true });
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
