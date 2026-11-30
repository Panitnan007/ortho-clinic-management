import { Body, Controller, Get, HttpCode, Ip, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, PasswordHasher, Public, TokenService } from '@nestjs/authentication';
import { IsNotEmpty, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from './auth.types.js';
import { LoginAttempts } from './login-attempts.js';
import { LoginThrottlerGuard } from './login-throttler.guard.js';
import { clearSessionCookie, setSessionCookie } from './session-cookie.js';
import { ALL_ROLES, Roles } from './roles.js';

class LoginDto {
  /** @example staff */
  @IsString()
  @IsNotEmpty()
  username: string;

  /** @example password123 */
  @IsString()
  @IsNotEmpty()
  password: string;
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly attempts: LoginAttempts,
  ) {}

  /** Sign in with username + password and receive a bearer token. */
  @Public()
  @UseGuards(LoginThrottlerGuard)
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginDto, @Ip() ip: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // 5 wrong passwords in a row for this account from this IP → locked for 15 minutes (429)
    const attemptKey = LoginAttempts.key(ip, body.username);
    this.attempts.assertAllowed(attemptKey);

    const found = await this.prisma.user.findFirst({
      where: { username: body.username, isActive: true },
    });
    // Always run the hash check (dummy hash when no user) so response time doesn't reveal valid usernames.
    const valid = await this.passwordHasher.verify(body.password, found?.passwordHash);
    if (!valid || !found) {
      this.attempts.recordFailure(attemptKey);
      throw new UnauthorizedException('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }
    this.attempts.clear(attemptKey);

    const { accessToken, expiresIn } = await this.tokens.issue(String(found.id), { method: 'password' });
    // The web app keeps the token in an httpOnly cookie that page scripts can't read (XSS can't steal it).
    // It is also returned in the body for API clients such as Swagger "Authorize".
    setSessionCookie(req, res, accessToken, expiresIn);
    const user: AuthUser = {
      id: found.id,
      username: found.username,
      fullName: found.fullName,
      role: found.role,
      patientId: found.patientId,
    };
    return { accessToken, expiresIn, user };
  }

  /** The current signed-in user (used by the frontend to restore the session). */
  @ApiBearerAuth()
  @Roles(...ALL_ROLES)
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  /**
   * Clears the session cookie. The JWT itself is stateless and expires on its own (JWT_EXPIRES_IN);
   * public so a browser with an already-expired cookie can still clear it.
   */
  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    clearSessionCookie(res);
  }
}
