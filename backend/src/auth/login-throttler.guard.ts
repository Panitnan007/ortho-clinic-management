import { Injectable } from '@nestjs/common';
import { ThrottlerException, ThrottlerGuard } from '@nestjs/throttler';

/** Sign-in requests per IP per minute, whatever the username — slows password spraying across accounts. */
export const LOGIN_THROTTLE = { ttl: 60_000, limit: 20 };

/** ThrottlerGuard for POST /auth/login only, answering in Thai. */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected override async throwThrottlingException(): Promise<void> {
    throw new ThrottlerException('มีการพยายามเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่');
  }
}
