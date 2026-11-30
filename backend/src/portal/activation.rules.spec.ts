import { ACTIVATION_TTL_MS, MAX_ACTIVATION_ATTEMPTS, codeMatches, generateCode, hashCode, maskPhone, unusableReason } from './activation.rules.js';

describe('activation codes', () => {
  it('are six digits, leading zeros kept', () => {
    for (let i = 0; i < 200; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });

  it('match only the same code for the same patient', () => {
    const stored = hashCode(2, '004271');
    expect(codeMatches(2, '004271', stored)).toBe(true);
    expect(codeMatches(2, '004272', stored)).toBe(false);
    expect(codeMatches(3, '004271', stored)).toBe(false); // another patient's code
  });

  it('reject anything that is not six digits without comparing', () => {
    const stored = hashCode(2, '004271');
    for (const typed of ['4271', '0042710', '00427a', '', ' 004271']) expect(codeMatches(2, typed, stored)).toBe(false);
  });

  it('never store the code itself', () => {
    expect(hashCode(2, '004271')).not.toContain('004271');
  });
});

describe('unusableReason', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  const fresh = { expiresAt: new Date(now.getTime() + ACTIVATION_TTL_MS), attempts: 0, usedAt: null, revokedAt: null };

  it('a fresh code is usable', () => {
    expect(unusableReason(fresh, now)).toBeNull();
    expect(unusableReason({ ...fresh, attempts: MAX_ACTIVATION_ATTEMPTS - 1 }, now)).toBeNull();
  });

  it.each([
    ['used', { usedAt: now }],
    ['revoked', { revokedAt: now }],
    ['expired', { expiresAt: now }],
    ['locked', { attempts: MAX_ACTIVATION_ATTEMPTS }],
  ] as const)('%s', (reason, patch) => {
    expect(unusableReason({ ...fresh, ...patch }, now)).toBe(reason);
  });
});

describe('maskPhone', () => {
  it('shows only the first 3 and last 4 digits', () => {
    expect(maskPhone('0891112233')).toBe('089-xxx-2233');
    expect(maskPhone('089-111-2233')).toBe('089-xxx-2233');
  });
});
