import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { PaymentMethod } from '../generated/prisma/enums.js';

const money = { maxDecimalPlaces: 2 };

export class CreateChargeDto {
  @Type(() => Number) @IsInt() @Min(1) patientId: number;
  /** Link to a plan (optional) */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) planId?: number;
  /** @example ถอนฟันกรามน้อยบนซ้าย */
  @IsString() @IsNotEmpty() @MaxLength(200) description: string;
  /** บาท @example 800 */
  @Type(() => Number) @IsNumber(money) @Min(0.01) @Max(1_000_000) amount: number;
  /** Defaults to today. @example 2026-12-01 */
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) chargeDate?: string;
}

export class CreatePaymentDto {
  @Type(() => Number) @IsInt() @Min(1) patientId: number;
  /** บาท — applied to the oldest outstanding items first @example 4000 */
  @Type(() => Number) @IsNumber(money) @Min(0.01) @Max(10_000_000) amount: number;
  @IsEnum(PaymentMethod) method: PaymentMethod;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

/** Why a receipt or charge is being cancelled — kept with the record. */
export class VoidDto {
  /** @example บันทึกยอดผิด รับจริง 600 บาท */
  @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
}

export class ListPaymentsQuery {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @Type(() => Number) @IsInt() patientId?: number;
}
