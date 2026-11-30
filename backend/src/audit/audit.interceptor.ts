import { HttpException, Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { catchError, tap, throwError, type Observable } from 'rxjs';
import type { AuthUser } from '../auth/auth.types.js';
import { AUDITED_ROUTES, FAILED_ACTIVATION, FAILED_LOGIN, describe, entityIdOf, routeKey } from './audit.rules.js';
import { AuditService } from './audit.service.js';

/**
 * Global interceptor: after a create / update / cancel request succeeds, writes who did it, what, to which
 * record and a short summary. Failed sign-ins are written too. Reads are never logged.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly audit: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser | null }>();
    const key = routeKey(req.method, (req.route as { path?: string } | undefined)?.path ?? req.path);
    const route = AUDITED_ROUTES[key];
    if (!route) return next.handle();

    const base = { method: req.method, path: req.originalUrl.split('?')[0], ip: req.ip ?? null };
    const typedUsername = typeof req.body?.username === 'string' ? (req.body.username as string).trim().toLowerCase() : null;

    return next.handle().pipe(
      tap((response: unknown) => {
        // On sign-in there is no req.user yet: the signed-in user is in the response
        const user = req.user ?? (response as { user?: AuthUser } | undefined)?.user ?? null;
        this.audit.record({
          ...base,
          ...route,
          userId: user?.id ?? null,
          username: user?.username ?? null,
          entityId: route.action.startsWith('auth.') ? null : entityIdOf(req.params, response),
          detail: route.action.startsWith('auth.') ? null : describe(req.body, response),
          status: context.switchToHttp().getResponse<Response>().statusCode,
        });
      }),
      catchError((error: unknown) => {
        if (route.action === 'auth.login' && error instanceof HttpException) {
          this.audit.record({
            ...base,
            ...FAILED_LOGIN,
            userId: null,
            username: typedUsername,
            entityId: null,
            detail: error.getStatus() === 429 ? 'ถูกล็อกชั่วคราว (ผิดหลายครั้ง)' : 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง',
            status: error.getStatus(),
          });
        }
        if (route.action === 'auth.activate' && error instanceof HttpException) {
          const hn = typeof req.body?.hn === 'string' ? (req.body.hn as string).trim().toUpperCase().slice(0, 20) : '-';
          this.audit.record({ ...base, ...FAILED_ACTIVATION, userId: null, username: null, entityId: null, detail: `HN ${hn}`, status: error.getStatus() });
        }
        return throwError(() => error);
      }),
    );
  }
}
