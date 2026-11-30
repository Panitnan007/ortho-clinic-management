import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiConflictResponse, ApiTags, OmitType, PartialType } from '@nestjs/swagger';
import { CurrentUser, PasswordHasher } from '@nestjs/authentication';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Roles } from '../auth/roles.js';
import type { AuthUser } from '../auth/auth.types.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class CreateUserDto {
  /** a–z, 0–9, . _ - (3–30 characters) @example dentist3 */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @Matches(/^[a-z0-9._-]{3,30}$/, { message: 'ชื่อผู้ใช้ต้องเป็น a–z, 0–9, . _ - ความยาว 3–30 ตัวอักษร' })
  username: string;

  @IsString() @MinLength(8, { message: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร' }) @MaxLength(72) password: string;

  /** @example ทพ. วิชัย ฟันดี */
  @Transform(trim) @IsString() @IsNotEmpty({ message: 'กรุณากรอกชื่อ-นามสกุล' }) @MaxLength(100) fullName: string;

  @IsEnum(Role, { message: 'บทบาทไม่ถูกต้อง' }) role: Role;

  /** Required for role PATIENT: the patient whose portal this account opens */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) patientId?: number;
}

class UpdateUserDto extends PartialType(OmitType(CreateUserDto, ['patientId'] as const)) {
  @IsOptional() @IsBoolean() isActive?: boolean;
}

const publicFields = {
  id: true,
  username: true,
  fullName: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  patient: { select: { id: true, hn: true, firstName: true, lastName: true } },
} as const;

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  /** All user accounts (active first). Admin only. */
  @Roles(Role.ADMIN)
  @Get()
  list() {
    return this.prisma.user.findMany({ select: publicFields, orderBy: [{ isActive: 'desc' }, { role: 'asc' }, { id: 'asc' }] });
  }

  /** Active dentists — used by appointment and plan forms (any signed-in user). */
  @Get('dentists')
  dentists() {
    return this.prisma.user.findMany({
      where: { role: Role.DENTIST, isActive: true },
      select: { id: true, fullName: true },
      orderBy: { fullName: 'asc' },
    });
  }

  /** Create a user account. Username is lower-cased; the password is hashed. */
  @Roles(Role.ADMIN)
  @ApiConflictResponse({ description: 'Username already taken' })
  @Post()
  async create(@Body() dto: CreateUserDto) {
    const { password, patientId, ...rest } = dto;
    // A patient account opens exactly one patient's portal; staff accounts are never linked to a patient
    if (dto.role === Role.PATIENT) {
      if (!patientId) throw new BadRequestException('บัญชีคนไข้ต้องเลือกคนไข้ที่จะเชื่อม');
      if (!(await this.prisma.patient.count({ where: { id: patientId } }))) throw new NotFoundException('ไม่พบข้อมูลคนไข้');
      if (await this.prisma.user.count({ where: { patientId } })) throw new BadRequestException('คนไข้รายนี้มีบัญชีพอร์ทัลอยู่แล้ว');
    }
    return this.prisma.user.create({
      data: { ...rest, patientId: dto.role === Role.PATIENT ? patientId : null, passwordHash: await this.passwordHasher.hash(password) },
      select: publicFields,
    });
  }

  /**
   * Edit name / role / password, or deactivate. Deactivated users can't sign in and their open
   * sessions stop working (the token check reads isActive). Records they made are kept.
   * An admin can't lock themselves out, and the last active admin can't be removed.
   */
  @Roles(Role.ADMIN)
  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto, @CurrentUser() me: AuthUser) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('ไม่พบผู้ใช้');

    const losesAdmin = target.role === Role.ADMIN && target.isActive && (dto.isActive === false || (dto.role !== undefined && dto.role !== Role.ADMIN));
    if (losesAdmin) {
      if (id === me.id) throw new BadRequestException('ไม่สามารถปิดบัญชีหรือเปลี่ยนบทบาทของตัวเองได้');
      const admins = await this.prisma.user.count({ where: { role: Role.ADMIN, isActive: true } });
      if (admins <= 1) throw new BadRequestException('ต้องมีผู้ดูแลระบบที่ใช้งานอยู่อย่างน้อย 1 คน');
    }
    if (dto.isActive === false && id === me.id) throw new BadRequestException('ไม่สามารถปิดบัญชีของตัวเองได้');
    // Staff ↔ patient would leave a portal account without a patient, or a staff account tied to one
    if (dto.role !== undefined && (dto.role === Role.PATIENT) !== (target.role === Role.PATIENT)) {
      throw new BadRequestException('เปลี่ยนบัญชีคนไข้เป็นบัญชีพนักงาน (หรือกลับกัน) ไม่ได้ กรุณาสร้างบัญชีใหม่');
    }

    const { password, ...rest } = dto;
    return this.prisma.user.update({
      where: { id },
      data: {
        ...rest,
        ...(password ? { passwordHash: await this.passwordHasher.hash(password) } : {}),
      },
      select: publicFields,
    });
  }
}
