import { randomBytes } from 'node:crypto';
import { Logger } from '@nestjs/common';

/**
 * JWT_SECRET is never hard-coded. When it isn't set (e.g. a quick `docker compose up` for a demo), make a
 * random 32-byte key for this process: tokens stay unforgeable, and the only cost is that everyone is
 * signed out when the API restarts. Set JWT_SECRET (.env) to keep sign-ins across restarts.
 */
export function ensureJwtSecret(env: NodeJS.ProcessEnv = process.env): 'configured' | 'generated' {
  if (env.JWT_SECRET?.trim()) return 'configured';
  env.JWT_SECRET = randomBytes(32).toString('base64');
  return 'generated';
}

if (ensureJwtSecret() === 'generated') {
  new Logger('Secrets').warn('JWT_SECRET is not set: using a random key for this run (sign-ins end when the API restarts)');
}
