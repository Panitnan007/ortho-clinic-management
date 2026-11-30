import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';
import { RolesGuard } from './roles.js';
import { ThrottlerModule } from '@nestjs/throttler';
import { LoginAttempts } from './login-attempts.js';
import { LOGIN_THROTTLE } from './login-throttler.guard.js';

@Module({
  // Only the sign-in route uses the throttler (see LoginThrottlerGuard); nothing else is rate limited.
  imports: [ThrottlerModule.forRoot([LOGIN_THROTTLE])],
  controllers: [AuthController],
  providers: [
    JwtAuthProvider,
    LoginAttempts,
    // Global guards run in module import order; AppModule imports AuthenticationModule first,
    // so the user is already resolved when this guard checks roles.
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
