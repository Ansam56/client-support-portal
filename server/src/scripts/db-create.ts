// npm run db:create (or db:create:test) - creates the database from DATABASE_URL if missing.
import { env } from '../config/env.js';
import { ensureDatabase } from '../db/migrator.js';

const dbName = new URL(env.DATABASE_URL).pathname.slice(1);
const created = await ensureDatabase(env.DATABASE_URL);

console.log(created ? `Created database "${dbName}"` : `Database "${dbName}" already exists`);
