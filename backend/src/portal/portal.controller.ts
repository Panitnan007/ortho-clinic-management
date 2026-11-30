import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { Role } from '../generated/prisma/enums.js';
import { Roles } from '../auth/roles.js';
import type { AuthUser } from '../auth/auth.types.js';
import { PortalService } from './portal.service.js';

/** Patient portal (role PATIENT): only the signed-in patient's own data. */
@ApiTags('Patient portal')
@ApiBearerAuth()
@Roles(Role.PATIENT)
@Controller('portal')
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  /** Upcoming and recent appointments, balance, installment schedule and receipts of the signed-in patient. */
  @Get('me')
  overview(@CurrentUser() user: AuthUser) {
    return this.portal.overview(user);
  }

  /** One of the patient's own receipts (for printing). */
  @Get('receipts/:id')
  receipt(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.portal.receipt(user, id);
  }
}
