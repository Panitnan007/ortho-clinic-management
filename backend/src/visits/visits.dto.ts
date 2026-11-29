import { OmitType, PartialType, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { CreateAppointmentDto } from '../appointments/appointments.dto.js';

/** Next appointment booked from the visit form — patient and dentist come from the visit. */
export class NextAppointmentDto extends OmitType(CreateAppointmentDto, ['patientId', 'dentistId'] as const) {}

/** Extra charge billed at this visit (extraction, scaling, …). */
export class VisitChargeDto {
  /** @example ถอนฟันกรามน้อยบนซ้าย */
  @IsString() @IsNotEmpty() @MaxLength(200) description: string;
  /** บาท @example 800 */
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1_000_000) amount: number;
}

export class CreateVisitDto {
  @Type(() => Number) @IsInt() @Min(1) patientId: number;

  /** The appointment this visit fulfils; it is marked ARRIVED. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) appointmentId?: number;

  /** Defaults to the patient's active plan. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) planId?: number;

  /** Required when an admin records the visit; a dentist always records as themselves. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) dentistId?: number;

  /** Defaults to now. */
  @IsOptional() @IsDateString() visitDate?: string;

  /** หัตถการที่ทำ @example ปรับลวด เปลี่ยนยางสีฟ้า */
  @IsString() @IsNotEmpty() @MaxLength(2000) procedures: string;

  /** หมายเหตุทันตแพทย์ @example ฟันหน้าล่างเริ่มเรียงตัว ให้ใส่ยางดึงต่อ */
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;

  /** Book the next appointment in the same step. */
  @IsOptional() @ValidateNested() @Type(() => NextAppointmentDto) nextAppointment?: NextAppointmentDto;

  /** Extra charges for this visit, added to the patient's balance in the same transaction. */
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => VisitChargeDto) charges?: VisitChargeDto[];
}

export class UpdateVisitDto extends PartialType(PickType(CreateVisitDto, ['procedures', 'notes'] as const)) {}

export class ListVisitsQuery {
  @IsOptional() @Type(() => Number) @IsInt() patientId?: number;
  @IsOptional() @Type(() => Number) @IsInt() planId?: number;
  @IsOptional() @Type(() => Number) @IsInt() dentistId?: number;
}
