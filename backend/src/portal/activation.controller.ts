import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public, TokenService } from '@nestjs/authentication';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import type { Request, Response } from 'express';
import { Role } from '../generated/prisma/enums.js';
import { ALL_ROLES, Roles } from '../auth/roles.js';
import type { AuthUser } from '../auth/auth.types.js';
import { LoginThrottlerGuard } from '../auth/login-throttler.guard.js';
import { setSessionCookie } from '../auth/session-cookie.js';
import { ActivationService } from './activation.service.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class IssueCodeDto {
  /** Also "send" the code to the patient's phone (simulated SMS, written to the server log) */
  @IsOptional() @IsBoolean() sendSms?: boolean;
}

class CheckCodeDto {
  /** @example HN000002 */
  @Transform(trim) @IsString() @IsNotEmpty({ message: 'กรุณากรอก HN' }) @MaxLength(20) hn: string;
  /** 6-digit code from the clinic @example 004271 */
  @Transform(trim) @Matches(/^\d{6}$/, { message: 'รหัสเปิดใช้งานต้องเป็นตัวเลข 6 หลัก' }) code: string;
}

class ActivateDto extends CheckCodeDto {
  /** New accounts only (ignored when resetting an existing account's password) @example thanakorn */
  @IsOptional() @IsString() @MaxLength(30) username?: string;
  @IsString() @MinLength(8, { message: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร' }) @MaxLength(72) password: string;
}

class ChangePasswordDto {
  @IsString() @IsNotEmpty({ message: 'กรุณากรอกรหัสผ่านปัจจุบัน' }) currentPassword: string;
  @IsString() @MinLength(8, { message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร' }) @MaxLength(72) newPassword: string;
}

/** Front desk: portal account status and activation codes for one patient. */
@ApiTags('Patient portal')
@ApiBearerAuth()
@Roles(Role.ADMIN, Role.STAFF)
@Controller('patients/:id/portal')
export class PortalAccountController {
  constructor(private readonly activation: ActivationService) {}

  /** Whether the patient has a portal account, and whether an unused code is waiting. */
  @Get()
  status(@Param('id', ParseIntPipe) id: number) {
    return this.activation.status(id);
  }

  /**
   * Issue a one-time 6-digit code (valid 7 days, 5 tries). Hand it over after checking the patient's ID.
   * Any earlier unused code stops working. The code is in this response only — it is stored hashed.
   */
  @Post('code')
  issue(@Param('id', ParseIntPipe) id: number, @Body() dto: IssueCodeDto, @CurrentUser() user: AuthUser) {
    return this.activation.issue(id, !!dto.sendSms, user);
  }
}

/** Patient side: activate with HN + code (no sign-in yet), and change password once signed in. */
@ApiTags('Auth')
@Controller('auth')
export class ActivationController {
  constructor(
    private readonly activation: ActivationService,
    private readonly tokens: TokenService,
  ) {}

  /** Step 1: check HN + code; tells whether an account exists (then step 2 only sets a new password). */
  @Public()
  @UseGuards(LoginThrottlerGuard)
  @HttpCode(200)
  @Post('activate/check')
  check(@Body() dto: CheckCodeDto) {
    return this.activation.check(dto.hn, dto.code);
  }

  /** Step 2: create the portal account (or set a new password) and sign in. */
  @Public()
  @UseGuards(LoginThrottlerGuard)
  @HttpCode(200)
  @Post('activate')
  async activate(@Body() dto: ActivateDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const user = await this.activation.activate(dto.hn, dto.code, dto.username, dto.password);
    const { accessToken, expiresIn } = await this.tokens.issue(String(user.id), { method: 'password' });
    setSessionCookie(req, res, accessToken, expiresIn);
    return { accessToken, expiresIn, user };
  }

  /** Change your own password (any signed-in account). */
  @ApiBearerAuth()
  @Roles(...ALL_ROLES)
  @HttpCode(204)
  @Post('change-password')
  async changePassword(@Body() dto: ChangePasswordDto, @CurrentUser() user: AuthUser) {
    await this.activation.changePassword(user, dto.currentPassword, dto.newPassword);
  }
}
