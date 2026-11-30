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

/**
 * Restrict a controller or handler to the given roles. No decorator = any signed-in clinic staff
 * (admin, dentist, staff) — but never a patient: patient-portal routes must name PATIENT explicitly.
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** Every role, patients included — for the few routes everyone signed in may call (e.g. GET /auth/me). */
export const ALL_ROLES: Role[] = ['ADMIN', 'DENTIST', 'STAFF', 'PATIENT'];

/**
 * The access rule, pure so it can be unit tested. A patient account reaches only routes that list PATIENT,
 * so forgetting @Roles on a new staff endpoint can never expose clinic data to patients.
 */
export function roleAllowed(required: readonly Role[] | undefined, role: Role): boolean {
  if (!required?.length) return role !== 'PATIENT';
  return required.includes(role);
}

/** Global guard, registered in AuthModule so it runs after AuthenticationModule's guard. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    // AuthenticationContext is empty inside guards, so read the user the auth guard put on the request.
    const user = context.switchToHttp().getRequest<{ user?: AuthUser | null }>().user;
    // No user: a @Public() route (sign-in) — the authentication guard already rejected anything else.
    if (!required?.length && !user) return true;
    // Fail closed: a role-restricted route must never run without a signed-in user.
    if (!user) throw new UnauthorizedException();
    if (!roleAllowed(required, user.role)) {
      throw new ForbiddenException('คุณไม่มีสิทธิ์ใช้งานส่วนนี้');
    }
    return true;
  }
}
