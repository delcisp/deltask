import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { conditions: ['@deltask/source'] },
  ssr: { resolve: { conditions: ['@deltask/source'] } },
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    globalSetup: ['tests/helpers/globalSetup.ts'],
    // Os testes de integração compartilham o banco de teste, então rodam em sequência.
    fileParallelism: false,
    testTimeout: 15_000,
  },
});
