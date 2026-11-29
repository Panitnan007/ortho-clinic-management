import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { PrismaExceptionFilter } from './common/prisma-exception.filter.js';
import { thaiValidationPipe } from './common/validation.js';
import { ThaiHttpExceptionFilter } from './common/thai-http.filter.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');
  app.enableCors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true });
  // Same options as before (whitelist, reject unknown fields, transform), with Thai error messages
  app.useGlobalPipes(thaiValidationPipe());
  // Prisma errors (unique, overlap, not found) and framework HTTP errors both answer in Thai
  app.useGlobalFilters(new ThaiHttpExceptionFilter(), new PrismaExceptionFilter());

  const config = new DocumentBuilder()
    .setTitle('Orthodontic Clinic API')
    .setDescription('ระบบบริหารงานคลินิกจัดฟัน — Login via POST /api/auth/login, then click "Authorize".')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config), {
    jsonDocumentUrl: 'api/docs-json',
    swaggerOptions: { persistAuthorization: true },
  });

  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
