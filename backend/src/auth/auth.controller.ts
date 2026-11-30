import { Body, Controller, Get, HttpCode, Ip, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, PasswordHasher, Public, TokenService } from '@nestjs/authentication';
import { IsNotEmpty, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from './auth.types.js';
import { LoginAttempts } from './login-attempts.js';
import { LoginThrottlerGuard } from './login-throttler.guard.js';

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
  async login(@Body() body: LoginDto, @Ip() ip: string) {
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
    const user: AuthUser = {
      id: found.id,
      username: found.username,
      fullName: found.fullName,
      role: found.role,
    };
    return { accessToken, expiresIn, user };
  }

  /** The current signed-in user (used by the frontend to restore the session). */
  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  /**
   * Stateless JWT: the client discards its token. Kept as an endpoint so the API contract
   * stays the same if server-side revocation is added later.
   */
  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(204)
  logout() {}
}
