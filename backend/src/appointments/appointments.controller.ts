import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiConflictResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { Role } from '../generated/prisma/enums.js';
import { Roles } from '../auth/roles.js';
import type { AuthUser } from '../auth/auth.types.js';
import { AppointmentsService } from './appointments.service.js';
import {
  CancelAppointmentDto,
  ConflictQuery,
  CreateAppointmentDto,
  ListAppointmentsQuery,
  RescheduleAppointmentDto,
  UpdateAppointmentStatusDto,
} from './appointments.dto.js';

@ApiTags('Appointments')
@ApiBearerAuth()
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  /** Appointments overlapping [from, to) — for the day/week calendar — or a patient's history. */
  @Get()
  list(@Query() query: ListAppointmentsQuery) {
    return this.appointments.list(query);
  }

  /** Check a time slot before saving. Returns clashing appointments for the dentist and for the patient. */
  @Get('conflicts')
  conflicts(@Query() query: ConflictQuery) {
    return this.appointments.conflicts(query);
  }

  /** One appointment, with patient, dentist and whether a visit was recorded. */
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.appointments.findOne(id);
  }

  /** Book an appointment. Dentists can book a patient's next visit themselves. */
  @Roles(Role.ADMIN, Role.STAFF, Role.DENTIST)
  @ApiConflictResponse({ description: 'The dentist or the patient already has an appointment in this time slot' })
  @Post()
  create(@Body() dto: CreateAppointmentDto, @CurrentUser() user: AuthUser) {
    return this.appointments.create(dto, user);
  }

  /** Move to a new time (and optionally another dentist). Status goes back to PENDING. */
  @Roles(Role.ADMIN, Role.STAFF)
  @ApiConflictResponse({ description: 'The new time clashes with another appointment' })
  @Patch(':id/reschedule')
  reschedule(@Param('id', ParseIntPipe) id: number, @Body() dto: RescheduleAppointmentDto) {
    return this.appointments.reschedule(id, dto);
  }

  /** Confirm, check in (ARRIVED) or mark a no-show. */
  @Roles(Role.ADMIN, Role.STAFF)
  @Patch(':id/status')
  updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAppointmentStatusDto) {
    return this.appointments.updateStatus(id, dto.status);
  }

  /** Cancel an upcoming appointment; a reason is required. Frees the time slot. */
  @Roles(Role.ADMIN, Role.STAFF)
  @Patch(':id/cancel')
  cancel(@Param('id', ParseIntPipe) id: number, @Body() dto: CancelAppointmentDto) {
    return this.appointments.cancel(id, dto);
  }
}
