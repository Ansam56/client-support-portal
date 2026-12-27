import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Tests read .env.test instead of .env (see src/config/env.ts).
    env: { NODE_ENV: 'test' },
  },
});
