import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, PartialType } from '@nestjs/swagger';
import { PasswordHasher } from '@nestjs/authentication';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Roles } from '../auth/roles.js';

class CreateUserDto {
  @IsString() @IsNotEmpty() username: string;
  @IsString() @MinLength(8) password: string;
  @IsString() @IsNotEmpty() fullName: string;
  @IsEnum(Role) role: Role;
}

class UpdateUserDto extends PartialType(CreateUserDto) {
  @IsOptional() @IsBoolean() isActive?: boolean;
}

const publicFields = {
  id: true,
  username: true,
  fullName: true,
  role: true,
  isActive: true,
  createdAt: true,
} as const;

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  @Roles(Role.ADMIN)
  @Get()
  list() {
    return this.prisma.user.findMany({ select: publicFields, orderBy: { id: 'asc' } });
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

  @Roles(Role.ADMIN)
  @Post()
  async create(@Body() dto: CreateUserDto) {
    const { password, ...rest } = dto;
    return this.prisma.user.create({
      data: { ...rest, passwordHash: await this.passwordHasher.hash(password) },
      select: publicFields,
    });
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto) {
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
