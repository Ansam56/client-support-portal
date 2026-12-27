import { beforeEach, describe, expect, it } from 'vitest';
import { pool } from '../../src/db/pool.js';
import { insertTicket, insertUser, resetDb } from '../helpers/db.js';

// PostgreSQL error codes we expect the schema to raise
const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

beforeEach(resetDb);

describe('users table', () => {
  it('defaults role to customer', async () => {
    const user = await insertUser({ role: undefined });

    expect(user.role).toBe('customer');
  });

  it('rejects an unknown role', async () => {
    await expect(insertUser({ role: 'superuser' })).rejects.toMatchObject({
      code: CHECK_VIOLATION,
    });
  });

  it('treats emails as unique regardless of case', async () => {
    await insertUser({ email: 'ana@example.com' });

    await expect(insertUser({ email: 'ANA@Example.com' })).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
    });
  });

  it('updates updated_at automatically on UPDATE', async () => {
    const user = await insertUser();

    await pool.query(`UPDATE users SET name = 'Renamed' WHERE id = $1`, [user.id]);
    const { rows } = await pool.query<{ changed: boolean }>(
      'SELECT updated_at > created_at AS changed FROM users WHERE id = $1',
      [user.id],
    );

    expect(rows[0]!.changed).toBe(true);
  });
});

describe('tickets table', () => {
  it('defaults new tickets to open / medium', async () => {
    const customer = await insertUser();
    const ticket = await insertTicket(customer.id);

    expect(ticket.status).toBe('open');
    expect(ticket.priority).toBe('medium');
  });

  it('rejects an unknown status', async () => {
    const customer = await insertUser();
    const ticket = await insertTicket(customer.id);

    await expect(
      pool.query(`UPDATE tickets SET status = 'pending' WHERE id = $1`, [ticket.id]),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('does not allow deleting a customer who has tickets', async () => {
    const customer = await insertUser();
    await insertTicket(customer.id);

    await expect(pool.query('DELETE FROM users WHERE id = $1', [customer.id])).rejects.toMatchObject(
      { code: FOREIGN_KEY_VIOLATION },
    );
  });

  it('unassigns tickets when the assigned agent is deleted', async () => {
    const customer = await insertUser();
    const agent = await insertUser({ role: 'agent' });
    const ticket = await insertTicket(customer.id, agent.id);

    await pool.query('DELETE FROM users WHERE id = $1', [agent.id]);
    const { rows } = await pool.query('SELECT assignee_id FROM tickets WHERE id = $1', [ticket.id]);

    expect(rows[0].assignee_id).toBeNull();
  });
});

describe('comments table', () => {
  it('defaults is_internal to false and is deleted with its ticket', async () => {
    const customer = await insertUser();
    const ticket = await insertTicket(customer.id);
    const { rows } = await pool.query<{ is_internal: boolean }>(
      `INSERT INTO comments (ticket_id, author_id, body) VALUES ($1, $2, 'Any update?')
       RETURNING is_internal`,
      [ticket.id, customer.id],
    );
    expect(rows[0]!.is_internal).toBe(false);

    await pool.query('DELETE FROM tickets WHERE id = $1', [ticket.id]);
    const { rowCount } = await pool.query('SELECT 1 FROM comments WHERE ticket_id = $1', [
      ticket.id,
    ]);

    expect(rowCount).toBe(0);
  });
});
