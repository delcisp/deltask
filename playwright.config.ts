import { defineConfig, devices } from '@playwright/test';
import { API_PORT, E2E_DATABASE_URL, MOCK_OLLAMA_PORT, WEB_PORT } from './e2e/env';

/**
 * E2E (roadmap, Fase 5): fluxos principais e acessibilidade em 360, 768 e 1280 px.
 * Sobe um Ollama falso, a API num banco próprio e o frontend em modo dev.
 * Rodar: npm run e2e (precisa do Postgres local; veja README).
 */
const chromium = devices['Desktop Chrome'];

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'off',
    // Navegador já instalado no ambiente (opcional).
    ...(process.env.PW_CHROMIUM_PATH && {
      launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH },
    }),
  },
  projects: [
    { name: 'mobile-360', use: { ...chromium, viewport: { width: 360, height: 740 } } },
    { name: 'tablet-768', use: { ...chromium, viewport: { width: 768, height: 1024 } } },
    { name: 'desktop-1280', use: { ...chromium, viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    {
      command: `node e2e/mock-ollama.mjs ${MOCK_OLLAMA_PORT}`,
      port: MOCK_OLLAMA_PORT,
      reuseExistingServer: false,
    },
    {
      command: 'npx tsx --conditions=@deltask/source e2e/server.ts',
      url: `http://localhost:${API_PORT}/api/v1/health`,
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        LOG_LEVEL: 'warn',
        DATABASE_URL: E2E_DATABASE_URL,
        WEB_ORIGIN: `http://localhost:${WEB_PORT}`,
        JWT_SECRET: 'e2e-secret-with-at-least-thirty-two-characters!!',
        AI_PROVIDER: 'ollama',
        OLLAMA_BASE_URL: `http://127.0.0.1:${MOCK_OLLAMA_PORT}`,
        NOTIFICATION_JOB_INTERVAL_MINUTES: '60',
      },
    },
    {
      command: `npm run dev -w frontend -- --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      env: { VITE_API_PROXY: `http://localhost:${API_PORT}` },
    },
  ],
});
