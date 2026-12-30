import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './tests/globalSetup.ts',
    // Os arquivos de teste compartilham o mesmo banco.
    fileParallelism: false,
    env: { NODE_ENV: 'test', DATABASE_URL: 'postgresql://atelie:atelie@localhost:5433/atelie_test' },
  },
});
