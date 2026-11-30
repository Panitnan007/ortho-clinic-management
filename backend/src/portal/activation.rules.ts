import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

/** How long a code given at the front desk stays usable */
export const ACTIVATION_TTL_MS = 7 * 24 * 60 * 60_000;
/** Wrong codes allowed against one activation before it is cancelled (6 digits: 1 in 200,000 to guess) */
export const MAX_ACTIVATION_ATTEMPTS = 5;

/** Six random digits, leading zeros kept: "004271" */
export function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/**
 * Only this hash is stored. Salted with the patient id so equal codes of different patients differ;
 * guessing is stopped by the attempt limit and expiry, not by the hash.
 */
export function hashCode(patientId: number, code: string): string {
  return createHash('sha256').update(`${patientId}:${code}`).digest('hex');
}

/** Constant-time comparison of a typed code against the stored hash. */
export function codeMatches(patientId: number, code: string, storedHash: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const a = Buffer.from(hashCode(patientId, code), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface ActivationState {
  expiresAt: Date;
  attempts: number;
  usedAt: Date | null;
  revokedAt: Date | null;
}

/** null when the code can still be used, otherwise why not (for logs; patients get one generic message). */
export function unusableReason(a: ActivationState, now = new Date()): 'used' | 'revoked' | 'expired' | 'locked' | null {
  if (a.usedAt) return 'used';
  if (a.revokedAt) return 'revoked';
  if (a.expiresAt <= now) return 'expired';
  if (a.attempts >= MAX_ACTIVATION_ATTEMPTS) return 'locked';
  return null;
}

/** "0891112233" → "089-xxx-2233" for the simulated SMS confirmation */
export function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, '');
  return d.length >= 7 ? `${d.slice(0, 3)}-xxx-${d.slice(-4)}` : 'xxx';
}
