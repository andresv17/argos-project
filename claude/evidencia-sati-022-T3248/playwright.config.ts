import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
process.env['ARGOS_E2E_DATABASE'] ??= join(mkdtempSync(join(tmpdir(), 'argos-sati3248-')), 'argos.sqlite');
const API = process.env['E2E_API_PORT'] ?? '3911';
const WEB = process.env['E2E_WEB_PORT'] ?? '5911';
export default defineConfig({
  testDir: '.', testMatch: 'capturas.spec.ts', workers: 1, retries: 0, timeout: 180_000, reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${WEB}`, locale: 'es-CO', timezoneId: 'America/Bogota' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'npx tsx src/infrastructure/http/server.ts', cwd: '../..', url: `http://127.0.0.1:${API}/api/auth/me`, reuseExistingServer: false, timeout: 120_000,
      env: { DATABASE_PATH: process.env['ARGOS_E2E_DATABASE']!, PORT: API, HOST: '127.0.0.1', APP_TIMEZONE: 'America/Bogota', COOKIE_SECURE: 'false', NODE_ENV: 'test' } },
    { command: 'npx vite', cwd: '../..', url: `http://127.0.0.1:${WEB}/api/auth/me`, reuseExistingServer: false, timeout: 120_000 },
  ],
});
