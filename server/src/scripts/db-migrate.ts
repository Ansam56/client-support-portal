// npm run db:migrate (or db:migrate:test) - applies pending SQL migrations.
import { env } from '../config/env.js';
import { runMigrations } from '../db/migrator.js';

const applied = await runMigrations(env.DATABASE_URL);

if (applied.length === 0) {
  console.log('Nothing to migrate');
} else {
  for (const file of applied) console.log(`Migrated: ${file}`);
}
