import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './tests/globalSetup.ts',
    // Os arquivos de teste compartilham o mesmo banco SQLite.
    fileParallelism: false,
    env: { NODE_ENV: 'test', DATABASE_URL: 'file:./test.db' },
  },
});
