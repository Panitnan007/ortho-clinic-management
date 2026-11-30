import { OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class CreatePatientDto {
  @IsString() @IsNotEmpty() firstName: string;
  @IsString() @IsNotEmpty() lastName: string;
  @IsOptional() @IsString() nickname?: string;

  /** @example 2008-05-14 */
  @IsDateString({ strict: true }) birthDate: string;

  @IsOptional() @IsIn(['M', 'F', 'OTHER']) gender?: string;

  /** Thai phone number, digits only or with dashes. @example 081-234-5678 */
  @Matches(/^0\d{1,2}-?\d{3}-?\d{4}$/, { message: 'รูปแบบเบอร์โทรไม่ถูกต้อง' })
  phone: string;

  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() address?: string;

  /** ประวัติแพ้ยา — leave empty when none. @example Penicillin */
  @IsOptional() @IsString() drugAllergies?: string;
  @IsOptional() @IsString() medicalNotes?: string;

  /**
   * Registering someone whose phone number or full name is already on file answers 409 with the
   * possible matches. Send true to register them anyway (e.g. twins sharing a parent's phone).
   */
  @IsOptional() @IsBoolean() confirmDuplicate?: boolean;
}

export class UpdatePatientDto extends PartialType(OmitType(CreatePatientDto, ['confirmDuplicate'] as const)) {}

export class SearchPatientsQuery {
  /** Matches HN, first/last name, nickname or phone. */
  @IsOptional() @IsString() q?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize: number = 20;
}
