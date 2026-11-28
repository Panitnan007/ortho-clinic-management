import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '../generated/prisma/enums.js';
import type { AuthUser } from './auth.types.js';

const ROLES_KEY = 'roles';

/** Restrict a controller or handler to the given roles. No decorator = any signed-in user. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** Global guard, registered in AuthModule so it runs after AuthenticationModule's guard. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;

    // AuthenticationContext is empty inside guards, so read the user the auth guard put on the request.
    // Fail closed: a role-restricted route must never run without a signed-in user.
    const user = context.switchToHttp().getRequest<{ user?: AuthUser | null }>().user;
    if (!user) throw new UnauthorizedException();
    if (!required.includes(user.role)) {
      throw new ForbiddenException('คุณไม่มีสิทธิ์ใช้งานส่วนนี้');
    }
    return true;
  }
}
