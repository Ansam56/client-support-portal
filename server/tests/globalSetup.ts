import { config } from 'dotenv';
import { ensureDatabase, runMigrations } from '../src/db/migrator.js';

// Runs once, before any test file. Makes `npm test` work on a fresh machine or in CI:
// the test database is created and migrated automatically.
export default async function setup() {
  config({ path: '.env.test', quiet: true });

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set for tests (.env.test)');

  await ensureDatabase(databaseUrl);
  await runMigrations(databaseUrl);
}
