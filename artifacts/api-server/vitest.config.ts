import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 20000,
    env: { NODE_ENV: 'test', LOG_LEVEL: 'silent' },
  },
  resolve: { conditions: ['workspace'] },
});
