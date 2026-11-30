import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '../generated/prisma/enums.js';
import { Roles } from '../auth/roles.js';
import { AuditService } from './audit.service.js';
import { ListAuditQuery } from './audit.dto.js';

@ApiTags('Audit')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  /** Who did what and when (newest first). Admin only; the log can't be edited or deleted through the API. */
  @Get()
  list(@Query() query: ListAuditQuery) {
    return this.audit.list(query);
  }
}
