import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MS = 15 * 60_000;

/**
 * Pure bookkeeping for failed sign-ins, keyed by "ip|username": after MAX_FAILED_LOGINS failures within
 * LOCKOUT_MS, that key is locked until the oldest failure ages out. A successful sign-in clears the key, so
 * staff who mistype once or twice are never locked. Kept in memory (one API instance); lost on restart.
 */
export class FailedLoginLog {
  private readonly failures = new Map<string, number[]>();

  /** Milliseconds until `key` may try again, or 0 when it isn't locked. */
  retryAfter(key: string, now = Date.now()): number {
    const recent = this.recent(key, now);
    if (recent.length < MAX_FAILED_LOGINS) return 0;
    return recent[recent.length - MAX_FAILED_LOGINS] + LOCKOUT_MS - now;
  }

  recordFailure(key: string, now = Date.now()): void {
    this.failures.set(key, [...this.recent(key, now), now]);
  }

  clear(key: string): void {
    this.failures.delete(key);
  }

  private recent(key: string, now: number): number[] {
    const kept = (this.failures.get(key) ?? []).filter((t) => now - t < LOCKOUT_MS);
    if (kept.length) this.failures.set(key, kept);
    else this.failures.delete(key);
    return kept;
  }
}

@Injectable()
export class LoginAttempts extends FailedLoginLog {
  static key(ip: string | undefined, username: string): string {
    return `${ip ?? '-'}|${username.trim().toLowerCase()}`;
  }

  /** Throws 429 with a Thai message when the key is locked. */
  assertAllowed(key: string): void {
    const wait = this.retryAfter(key);
    if (wait > 0) {
      throw new HttpException(
        `เข้าสู่ระบบผิดเกิน ${MAX_FAILED_LOGINS} ครั้ง กรุณารอ ${Math.ceil(wait / 60_000)} นาทีแล้วลองใหม่`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
