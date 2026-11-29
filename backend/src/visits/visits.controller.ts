import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiConflictResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { Role } from '../generated/prisma/enums.js';
import { Roles } from '../auth/roles.js';
import type { AuthUser } from '../auth/auth.types.js';
import { VisitsService } from './visits.service.js';
import { CreateVisitDto, ListVisitsQuery, UpdateVisitDto } from './visits.dto.js';

@ApiTags('Visits')
@ApiBearerAuth()
@Controller('visits')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  /** Treatment history, newest first. */
  @Get()
  list(@Query() query: ListVisitsQuery) {
    return this.visits.list(query);
  }

  /** One treatment record, with plan, linked and next appointment. */
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.visits.findOne(id);
  }

  /**
   * Record a visit (procedures, notes) and optionally book the next appointment.
   * The linked appointment is marked ARRIVED. If the next appointment clashes, nothing is saved.
   */
  @Roles(Role.ADMIN, Role.DENTIST)
  @ApiConflictResponse({ description: 'The appointment already has a visit, or the next appointment clashes' })
  @Post()
  create(@Body() dto: CreateVisitDto, @CurrentUser() user: AuthUser) {
    return this.visits.create(dto, user);
  }

  /** Edit procedures/notes — the recording dentist or an admin only. */
  @Roles(Role.ADMIN, Role.DENTIST)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateVisitDto, @CurrentUser() user: AuthUser) {
    return this.visits.update(id, dto, user);
  }
}
