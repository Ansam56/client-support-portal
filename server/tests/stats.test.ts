import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { bearer, createUserWithToken } from './helpers/auth.js';
import { resetDb } from './helpers/db.js';
import { createTicketViaApi } from './helpers/tickets.js';

const app = createApp();

beforeEach(resetDb);

describe('GET /api/stats', () => {
  it('returns zeroed stats when there are no tickets', async () => {
    const agent = await createUserWithToken('agent');

    const res = await request(app).get('/api/stats').set(bearer(agent.token));

    expect(res.status).toBe(200);
    expect(res.body.stats).toEqual({
      total: 0,
      byStatus: { open: 0, in_progress: 0, resolved: 0, closed: 0 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 0 },
      unassignedOpen: 0,
      avgResolutionHours: null,
    });
  });

  it('counts tickets by status and priority and averages resolution time', async () => {
    const customer = await createUserWithToken('customer');
    const admin = await createUserWithToken('admin');
    const t1 = await createTicketViaApi(app, customer.token, { priority: 'urgent' });
    const t2 = await createTicketViaApi(app, customer.token, { priority: 'low' });
    await createTicketViaApi(app, customer.token, { priority: 'low' });

    // Resolve two tickets, then backdate their creation for a predictable average (2h and 4h).
    for (const t of [t1, t2]) {
      await request(app).patch(`/api/tickets/${t.id}`).set(bearer(admin.token)).send({ status: 'resolved' });
    }
    await pool.query(`UPDATE tickets SET created_at = resolved_at - interval '2 hours' WHERE id = $1`, [t1.id]);
    await pool.query(`UPDATE tickets SET created_at = resolved_at - interval '4 hours' WHERE id = $1`, [t2.id]);

    const res = await request(app).get('/api/stats').set(bearer(admin.token));

    expect(res.body.stats).toMatchObject({
      total: 3,
      byStatus: { open: 1, resolved: 2 },
      byPriority: { urgent: 1, low: 2, medium: 0 },
      unassignedOpen: 1,
      avgResolutionHours: 3,
    });
  });

  it('is not available to customers', async () => {
    const customer = await createUserWithToken('customer');

    const res = await request(app).get('/api/stats').set(bearer(customer.token));

    expect(res.status).toBe(403);
  });
});
