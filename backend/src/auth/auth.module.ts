import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';
import { RolesGuard } from './roles.js';

@Module({
  controllers: [AuthController],
  providers: [
    JwtAuthProvider,
    // Global guards run in module import order; AppModule imports AuthenticationModule first,
    // so the user is already resolved when this guard checks roles.
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
