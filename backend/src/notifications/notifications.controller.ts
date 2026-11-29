import { Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { Role } from '../generated/prisma/enums.js';
import { Roles } from '../auth/roles.js';
import { NotificationsService } from './notifications.service.js';

class ReminderDateQuery {
  /** Appointments on this Bangkok date; defaults to tomorrow @example 2026-11-30 */
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'วันที่ต้องอยู่ในรูปแบบ YYYY-MM-DD' }) date?: string;
}

class ListNotificationsQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) appointmentId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) take?: number;
}

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** Sent reminders (simulated SMS / e-mail), newest first. */
  @Get()
  list(@Query() q: ListNotificationsQuery) {
    return this.notifications.list(q);
  }

  /** How many appointments a reminder run for the date would cover, and how many were already reminded. */
  @Roles(Role.ADMIN, Role.STAFF)
  @Get('reminders/preview')
  preview(@Query() q: ReminderDateQuery) {
    return this.notifications.preview(q.date);
  }

  /**
   * Send reminders now for upcoming appointments on the date (default tomorrow). Simulated: messages are
   * stored and logged, not delivered. Safe to repeat — an appointment is never reminded twice on a channel.
   * The server also runs this automatically every day after 18:00 (Bangkok).
   */
  @Roles(Role.ADMIN, Role.STAFF)
  @Post('reminders/run')
  run(@Query() q: ReminderDateQuery) {
    return this.notifications.sendReminders(q.date);
  }
}
