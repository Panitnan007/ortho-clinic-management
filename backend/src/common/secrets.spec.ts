import { ensureJwtSecret } from './secrets.js';

describe('ensureJwtSecret', () => {
  it('keeps a configured secret', () => {
    const env = { JWT_SECRET: 'x'.repeat(40) };
    expect(ensureJwtSecret(env)).toBe('configured');
    expect(env.JWT_SECRET).toBe('x'.repeat(40));
  });

  it.each([undefined, '', '   '])('generates a random 32-byte key when it is %j', (value) => {
    const env: NodeJS.ProcessEnv = { JWT_SECRET: value };
    expect(ensureJwtSecret(env)).toBe('generated');
    expect(Buffer.from(env.JWT_SECRET!, 'base64')).toHaveLength(32);
  });

  it('generates a different key each run', () => {
    const a: NodeJS.ProcessEnv = {};
    const b: NodeJS.ProcessEnv = {};
    ensureJwtSecret(a);
    ensureJwtSecret(b);
    expect(a.JWT_SECRET).not.toBe(b.JWT_SECRET);
  });
});
