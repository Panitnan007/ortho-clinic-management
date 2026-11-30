import { Injectable } from '@nestjs/common';
import { AuthenticationRegistry, JwtBearerProvider, type JwtClaims } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from './auth.types.js';

/**
 * Verifies `Authorization: Bearer <jwt>` and reloads the user on every request,
 * so a deactivated account or a role change takes effect immediately (roles are not trusted from the token).
 */
@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly prisma: PrismaService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async validate({ sub }: JwtClaims): Promise<AuthUser | null> {
    const id = Number(sub);
    if (!Number.isInteger(id)) return null;
    return this.prisma.user.findFirst({
      where: { id, isActive: true },
      select: { id: true, username: true, fullName: true, role: true, patientId: true },
    });
  }
}
