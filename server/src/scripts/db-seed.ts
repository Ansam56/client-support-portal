// npm run db:seed - creates demo accounts for local development (like Laravel's DatabaseSeeder).
// Safe to run more than once: existing accounts are skipped.
import { env } from '../config/env.js';
import { pool } from '../db/pool.js';
import { createUser } from '../modules/users/users.service.js';
import type { Role } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';

if (env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo accounts in production.');
  process.exit(1);
}

// Demo-only password, shared by all seeded accounts. Never use it for real accounts.
const DEMO_PASSWORD = 'Password123!';

const demoUsers: { name: string; email: string; role: Role }[] = [
  { name: 'Ada Admin', email: 'admin@example.com', role: 'admin' },
  { name: 'Alex Agent', email: 'agent@example.com', role: 'agent' },
  { name: 'Sam Agent', email: 'agent2@example.com', role: 'agent' },
  { name: 'Casey Customer', email: 'customer@example.com', role: 'customer' },
  { name: 'Jordan Customer', email: 'customer2@example.com', role: 'customer' },
];

try {
  for (const demo of demoUsers) {
    try {
      await createUser({ ...demo, password: DEMO_PASSWORD });
      console.log(`Created ${demo.role.padEnd(8)} ${demo.email}`);
    } catch (err) {
      if (err instanceof AppError && err.statusCode === 409) {
        console.log(`Exists  ${demo.role.padEnd(8)} ${demo.email}`);
      } else {
        throw err;
      }
    }
  }
  console.log(`\nAll demo accounts use the password defined in src/scripts/db-seed.ts`);
} finally {
  await pool.end();
}
