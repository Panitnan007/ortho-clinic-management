import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ListAuditQuery } from './audit.dto.js';

export interface AuditEntry {
  userId: number | null;
  username: string | null;
  action: string;
  label: string;
  method: string;
  path: string;
  entityId: number | null;
  detail: string | null;
  status: number;
  ip: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Fire and forget: a failure to write the log must never fail (or slow down) the request itself. */
  record(entry: AuditEntry): void {
    this.prisma.auditLog.create({ data: entry }).catch((e: unknown) => this.logger.error(`audit log not written: ${String(e)}`));
  }

  async list({ from, to, userId, action, q, page, pageSize }: ListAuditQuery) {
    const where: Prisma.AuditLogWhereInput = {
      createdAt: { gte: from ? new Date(from) : undefined, lt: to ? new Date(to) : undefined },
      userId,
      action: action ? { startsWith: action } : undefined,
      ...(q
        ? { OR: [{ detail: { contains: q, mode: 'insensitive' } }, { label: { contains: q } }, { username: { contains: q, mode: 'insensitive' } }] }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        include: { user: { select: { fullName: true, role: true } } },
        orderBy: { id: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }
}
