import { execSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';

/**
 * Brings the e2e database up to date before any test file runs: applies migrations (creating the
 * database if needed) and loads the demo seed, which is idempotent. Refuses anything that doesn't look
 * like a throwaway test database.
 */
export default function setup(project: TestProject) {
  const url = project.config.env.DATABASE_URL as string;
  const name = new URL(url).pathname.slice(1);
  if (!/e2e|test/i.test(name)) {
    throw new Error(`e2e tests write data: refusing to run against "${name}". Use a database whose name contains "e2e" or "test" (E2E_DATABASE_URL).`);
  }
  const env = { ...process.env, DATABASE_URL: url };
  execSync('npx prisma migrate deploy', { env, stdio: 'inherit' });
  execSync('npx tsx prisma/seed.ts', { env, stdio: 'inherit' });
}
