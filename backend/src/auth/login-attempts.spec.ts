import { FailedLoginLog, LOCKOUT_MS, LoginAttempts, MAX_FAILED_LOGINS } from './login-attempts.js';

describe('FailedLoginLog', () => {
  const t0 = 1_000_000;

  it(`allows up to ${MAX_FAILED_LOGINS - 1} failures, locks on the ${MAX_FAILED_LOGINS}th`, () => {
    const log = new FailedLoginLog();
    for (let i = 0; i < MAX_FAILED_LOGINS - 1; i++) log.recordFailure('k', t0 + i);
    expect(log.retryAfter('k', t0 + 10)).toBe(0);
    log.recordFailure('k', t0 + 10);
    expect(log.retryAfter('k', t0 + 10)).toBeGreaterThan(0);
  });

  it('unlocks once the oldest counted failure is older than the lockout window', () => {
    const log = new FailedLoginLog();
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) log.recordFailure('k', t0);
    expect(log.retryAfter('k', t0 + LOCKOUT_MS - 1)).toBe(1);
    expect(log.retryAfter('k', t0 + LOCKOUT_MS)).toBe(0);
  });

  it('a successful sign-in clears the count', () => {
    const log = new FailedLoginLog();
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) log.recordFailure('k', t0);
    log.clear('k');
    expect(log.retryAfter('k', t0)).toBe(0);
  });

  it('keys are independent (another account or another IP is not locked)', () => {
    const log = new FailedLoginLog();
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) log.recordFailure('a', t0);
    expect(log.retryAfter('b', t0)).toBe(0);
  });
});

describe('LoginAttempts', () => {
  it('keys by IP and case-insensitive username', () => {
    expect(LoginAttempts.key('1.2.3.4', ' Admin ')).toBe('1.2.3.4|admin');
  });

  it('answers 429 in Thai while locked', () => {
    const attempts = new LoginAttempts();
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) attempts.recordFailure('k');
    expect(() => attempts.assertAllowed('k')).toThrow(/กรุณารอ \d+ นาที/);
  });
});
