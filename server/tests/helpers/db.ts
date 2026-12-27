import { pool } from '../../src/db/pool.js';

/** Empties every table and restarts ids at 1, so each test starts clean. */
export async function resetDb() {
  await pool.query('TRUNCATE comments, tickets, users RESTART IDENTITY CASCADE');
}

let emailCounter = 0;

/** Inserts a user directly in the database (no API, no password hashing). */
export async function insertUser(
  overrides: Partial<{ name: string; email: string; role: string }> = {},
) {
  emailCounter += 1;
  const { rows } = await pool.query<{ id: number; email: string; role: string }>(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, 'not-a-real-hash', $3)
     RETURNING id, email, role`,
    [
      overrides.name ?? 'Test User',
      overrides.email ?? `user${emailCounter}@example.com`,
      overrides.role ?? 'customer',
    ],
  );
  return rows[0]!;
}

/** Inserts a ticket directly in the database. */
export async function insertTicket(customerId: number, assigneeId: number | null = null) {
  const { rows } = await pool.query<{
    id: number;
    status: string;
    priority: string;
    assignee_id: number | null;
  }>(
    `INSERT INTO tickets (title, description, customer_id, assignee_id)
     VALUES ('Cannot log in', 'I get an error when I log in', $1, $2)
     RETURNING id, status, priority, assignee_id`,
    [customerId, assigneeId],
  );
  return rows[0]!;
}
