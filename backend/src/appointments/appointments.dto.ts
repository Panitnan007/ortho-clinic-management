import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { AppointmentStatus } from '../generated/prisma/enums.js';

export class CreateAppointmentDto {
  @Type(() => Number) @IsInt() @Min(1) patientId: number;
  @Type(() => Number) @IsInt() @Min(1) dentistId: number;

  /** ISO 8601 with timezone. @example 2026-12-01T10:00:00+07:00 */
  @IsDateString() startAt: string;
  /** @example 2026-12-01T10:30:00+07:00 */
  @IsDateString() endAt: string;

  /** @example ปรับลวดประจำเดือน */
  @IsOptional() @IsString() @MaxLength(200) reason?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class RescheduleAppointmentDto {
  @IsDateString() startAt: string;
  @IsDateString() endAt: string;
  /** Move to another dentist at the same time (optional). */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) dentistId?: number;
}

/** Cancelling has its own endpoint because it requires a reason. */
export class UpdateAppointmentStatusDto {
  @IsIn([AppointmentStatus.CONFIRMED, AppointmentStatus.ARRIVED, AppointmentStatus.NO_SHOW])
  status: AppointmentStatus;
}

export class CancelAppointmentDto {
  /** @example คนไข้ติดธุระ ขอเลื่อนไปเดือนหน้า */
  @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
}

export class ListAppointmentsQuery {
  /** Range start (inclusive). Required unless patientId is given. @example 2026-11-30T00:00:00+07:00 */
  @IsOptional() @IsDateString() from?: string;
  /** Range end (exclusive). @example 2026-12-07T00:00:00+07:00 */
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @Type(() => Number) @IsInt() dentistId?: number;
  @IsOptional() @Type(() => Number) @IsInt() patientId?: number;
  @IsOptional() @IsEnum(AppointmentStatus) status?: AppointmentStatus;
}

export class ConflictQuery {
  @Type(() => Number) @IsInt() dentistId: number;
  @IsOptional() @Type(() => Number) @IsInt() patientId?: number;
  @IsDateString() startAt: string;
  @IsDateString() endAt: string;
  /** The appointment being rescheduled, so it isn't reported as clashing with itself. */
  @IsOptional() @Type(() => Number) @IsInt() excludeId?: number;
}
