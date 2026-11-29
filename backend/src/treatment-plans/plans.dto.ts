import { PartialType, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { PlanStatus, PlanType } from '../generated/prisma/enums.js';
import { MAX_INSTALLMENTS } from '../billing/installments.js';

const money = { maxDecimalPlaces: 2 };
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** The money part of a plan — also what the form sends to /preview. */
export class ScheduleInputDto {
  /** ราคารวม (บาท) @example 45000 */
  @Type(() => Number) @IsNumber(money) @Min(1) @Max(10_000_000) totalPrice: number;
  /** เงินดาวน์ (บาท) @example 5000 */
  @Type(() => Number) @IsNumber(money) @Min(0) downPayment: number;
  /** จำนวนงวดผ่อน (0 = จ่ายเต็มจำนวน) @example 24 */
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_INSTALLMENTS) installmentCount: number;
  /** วันเริ่มรักษา = วันชำระเงินดาวน์ @example 2026-12-01 */
  @Matches(DATE_ONLY, { message: 'วันเริ่มรักษาต้องอยู่ในรูปแบบ YYYY-MM-DD' }) startDate: string;
}

export class CreatePlanDto extends ScheduleInputDto {
  @Type(() => Number) @IsInt() @Min(1) patientId: number;
  @Type(() => Number) @IsInt() @Min(1) dentistId: number;
  @IsEnum(PlanType) type: PlanType;
  /** @example จัดฟันบน-ล่าง */
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  /** ระยะเวลาโดยประมาณ (เดือน) @example 24 */
  @Type(() => Number) @IsInt() @Min(1) @Max(120) estimatedMonths: number;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

/** Financial fields are fixed once the installment schedule exists. */
export class UpdatePlanDto extends PartialType(PickType(CreatePlanDto, ['dentistId', 'title', 'estimatedMonths', 'note'] as const)) {}

export class UpdatePlanStatusDto {
  @IsIn([PlanStatus.RETAINER, PlanStatus.COMPLETED, PlanStatus.CANCELLED]) status: PlanStatus;
}

export class ListPlansQuery {
  @IsOptional() @IsEnum(PlanStatus) status?: PlanStatus;
  @IsOptional() @Type(() => Number) @IsInt() patientId?: number;
  @IsOptional() @Type(() => Number) @IsInt() dentistId?: number;
}
