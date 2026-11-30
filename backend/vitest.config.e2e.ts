import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * End-to-end tests: the real app over HTTP (Supertest) against a real PostgreSQL database.
 * They write data, so they run on their own database — E2E_DATABASE_URL, default `ortho_e2e` on localhost —
 * which test/global-setup.ts migrates and seeds first. Never point it at a database you care about:
 * the setup refuses any database whose name doesn't contain "e2e" or "test".
 */
const databaseUrl = process.env.E2E_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/ortho_e2e?schema=public';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['test/global-setup.ts'],
    // One app, one database: run the files one after another
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      DATABASE_URL: databaseUrl,
      JWT_SECRET: 'e2e-only-secret-0123456789abcdefghijklmnopqrstuvwxyz',
      REMINDERS_AUTO: 'off',
      UPLOAD_DIR: mkdtempSync(join(tmpdir(), 'ortho-e2e-uploads-')),
    },
  },
});
