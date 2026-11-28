import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from './prisma.service.js';

type Tx = Prisma.TransactionClient;

/**
 * Atomic running numbers (HN, receipt numbers).
 * `upsert … increment` is a single row-locked UPDATE, so concurrent requests never get the same number.
 */
@Injectable()
export class CounterService {
  constructor(private readonly prisma: PrismaService) {}

  async next(key: string, tx: Tx = this.prisma): Promise<number> {
    const row = await tx.counter.upsert({
      where: { key },
      create: { key, value: 1 },
      update: { value: { increment: 1 } },
    });
    return row.value;
  }

  /** HN000001 */
  async nextHn(tx?: Tx): Promise<string> {
    const n = await this.next('HN', tx);
    return `HN${String(n).padStart(6, '0')}`;
  }

  /** RC2611-00001 — resets every month (Buddhist-era year + month) */
  async nextReceiptNo(date: Date, tx?: Tx): Promise<string> {
    const yy = String((date.getFullYear() + 543) % 100).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const n = await this.next(`RC${yy}${mm}`, tx);
    return `RC${yy}${mm}-${String(n).padStart(5, '0')}`;
  }
}
