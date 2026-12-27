import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Tests read .env.test instead of .env (see src/config/env.ts).
    env: { NODE_ENV: 'test' },
    // Runs once before all tests: creates and migrates the test database.
    globalSetup: ['tests/globalSetup.ts'],
    // Runs inside every test file: closes the DB pool when the file finishes.
    setupFiles: ['tests/setup.ts'],
    // All test files share one database, so run files one after another
    // to stop one file's cleanup from deleting another file's data.
    fileParallelism: false,
  },
});
