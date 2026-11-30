import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 20000,
    env: { NODE_ENV: 'test', LOG_LEVEL: 'silent', INTAKE_ENCRYPTION_KEY: 'dGVzdC1rZXktdGVzdC1rZXktdGVzdC1rZXktMTIzNDU=' },
  },
  resolve: { conditions: ['workspace'] },
});
