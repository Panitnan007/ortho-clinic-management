import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';
import { CounterService } from './counter.service.js';

@Global()
@Module({
  providers: [PrismaService, CounterService],
  exports: [PrismaService, CounterService],
})
export class PrismaModule {}
