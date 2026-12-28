import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { bearer, createUserWithToken } from './helpers/auth.js';
import { resetDb } from './helpers/db.js';
import { createTicketViaApi } from './helpers/tickets.js';

const app = createApp();

type Actor = Awaited<ReturnType<typeof createUserWithToken>>;
let customer: Actor;
let otherCustomer: Actor;
let agent: Actor;
let otherAgent: Actor;
let admin: Actor;

beforeEach(async () => {
  await resetDb();
  customer = await createUserWithToken('customer');
  otherCustomer = await createUserWithToken('customer');
  agent = await createUserWithToken('agent');
  otherAgent = await createUserWithToken('agent');
  admin = await createUserWithToken('admin');
});

describe('POST /api/tickets', () => {
  it('lets a customer open a ticket', async () => {
    const res = await request(app)
      .post('/api/tickets')
      .set(bearer(customer.token))
      .send({ title: 'Invoice is wrong', description: 'I was charged twice.', priority: 'high' });

    expect(res.status).toBe(201);
    expect(res.body.ticket).toMatchObject({
      title: 'Invoice is wrong',
      status: 'open',
      priority: 'high',
      assignee: null,
      customer: { id: customer.user.id },
    });
  });

  it('forbids staff from opening tickets', async () => {
    const res = await request(app)
      .post('/api/tickets')
      .set(bearer(agent.token))
      .send({ title: 'Agent ticket', description: 'Should not work.' });

    expect(res.status).toBe(403);
  });

  it('validates the body', async () => {
    const res = await request(app)
      .post('/api/tickets')
      .set(bearer(customer.token))
      .send({ title: 'x', priority: 'critical' });

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.details)).toEqual(
      expect.arrayContaining(['title', 'description', 'priority']),
    );
  });
});

describe('GET /api/tickets', () => {
  it('shows customers only their own tickets', async () => {
    await createTicketViaApi(app, customer.token, { title: 'Mine' });
    await createTicketViaApi(app, otherCustomer.token, { title: 'Not mine' });

    const res = await request(app).get('/api/tickets').set(bearer(customer.token));

    expect(res.status).toBe(200);
    expect(res.body.data.map((t: { title: string }) => t.title)).toEqual(['Mine']);
  });

  it('shows staff every ticket', async () => {
    await createTicketViaApi(app, customer.token);
    await createTicketViaApi(app, otherCustomer.token);

    const res = await request(app).get('/api/tickets').set(bearer(agent.token));

    expect(res.body.pagination.total).toBe(2);
  });

  it('filters by status and priority', async () => {
    const t1 = await createTicketViaApi(app, customer.token, { priority: 'urgent' });
    await createTicketViaApi(app, customer.token, { priority: 'urgent' });
    await createTicketViaApi(app, customer.token, { priority: 'low' });
    await request(app).patch(`/api/tickets/${t1.id}`).set(bearer(agent.token)).send({ status: 'resolved' });

    const res = await request(app)
      .get('/api/tickets?status=open&priority=urgent')
      .set(bearer(agent.token));

    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data[0]).toMatchObject({ status: 'open', priority: 'urgent' });
  });

  it('searches title and description, case-insensitively', async () => {
    await createTicketViaApi(app, customer.token, { title: 'Billing problem' });
    await createTicketViaApi(app, customer.token, { description: 'My BILLING address is wrong' });
    await createTicketViaApi(app, customer.token, { title: 'Login issue' });

    const res = await request(app).get('/api/tickets?search=billing').set(bearer(agent.token));

    expect(res.body.pagination.total).toBe(2);
  });

  it('treats % in a search as a literal character', async () => {
    await createTicketViaApi(app, customer.token, { title: 'Discount of 50% not applied' });
    await createTicketViaApi(app, customer.token, { title: 'Discount of 50 euros' });

    const res = await request(app).get('/api/tickets?search=50%25').set(bearer(agent.token));

    expect(res.body.pagination.total).toBe(1);
  });

  it('filters by assignee: me and unassigned', async () => {
    const t1 = await createTicketViaApi(app, customer.token);
    await createTicketViaApi(app, customer.token);
    await request(app)
      .patch(`/api/tickets/${t1.id}`)
      .set(bearer(agent.token))
      .send({ assigneeId: agent.user.id });

    const mine = await request(app).get('/api/tickets?assignee=me').set(bearer(agent.token));
    const unassigned = await request(app)
      .get('/api/tickets?assignee=unassigned')
      .set(bearer(agent.token));

    expect(mine.body.data.map((t: { id: number }) => t.id)).toEqual([t1.id]);
    expect(unassigned.body.pagination.total).toBe(1);
  });

  it('paginates results', async () => {
    for (let i = 0; i < 5; i++) await createTicketViaApi(app, customer.token, { title: `Ticket ${i}` });

    const res = await request(app).get('/api/tickets?page=2&pageSize=2').set(bearer(agent.token));

    expect(res.body.data).toHaveLength(2);
    expect(res.body.pagination).toEqual({ page: 2, pageSize: 2, total: 5, totalPages: 3 });
  });

  it('sorts by priority, most urgent first', async () => {
    await createTicketViaApi(app, customer.token, { priority: 'low' });
    await createTicketViaApi(app, customer.token, { priority: 'urgent' });
    await createTicketViaApi(app, customer.token, { priority: 'medium' });

    const res = await request(app).get('/api/tickets?sort=priority').set(bearer(agent.token));

    expect(res.body.data.map((t: { priority: string }) => t.priority)).toEqual([
      'urgent',
      'medium',
      'low',
    ]);
  });

  it('rejects invalid query parameters', async () => {
    const res = await request(app)
      .get('/api/tickets?status=done&pageSize=1000')
      .set(bearer(agent.token));

    expect(res.status).toBe(400);
  });
});

describe('GET /api/tickets/:id', () => {
  it("returns 404 (not 403) for another customer's ticket", async () => {
    const ticket = await createTicketViaApi(app, otherCustomer.token);

    const res = await request(app).get(`/api/tickets/${ticket.id}`).set(bearer(customer.token));

    expect(res.status).toBe(404);
  });

  it('lets the owner and staff view the ticket', async () => {
    const ticket = await createTicketViaApi(app, customer.token);

    const owner = await request(app).get(`/api/tickets/${ticket.id}`).set(bearer(customer.token));
    const staff = await request(app).get(`/api/tickets/${ticket.id}`).set(bearer(agent.token));

    expect(owner.status).toBe(200);
    expect(staff.status).toBe(200);
  });

  it('returns 400 for a non-numeric id and 404 for a missing one', async () => {
    const bad = await request(app).get('/api/tickets/abc').set(bearer(agent.token));
    const missing = await request(app).get('/api/tickets/99999').set(bearer(agent.token));

    expect(bad.status).toBe(400);
    expect(missing.status).toBe(404);
  });
});

describe('PATCH /api/tickets/:id', () => {
  it('sets resolvedAt when resolved and clears it when reopened', async () => {
    const ticket = await createTicketViaApi(app, customer.token);

    const resolved = await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .set(bearer(agent.token))
      .send({ status: 'resolved', priority: 'high' });
    const reopened = await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .set(bearer(agent.token))
      .send({ status: 'open' });

    expect(resolved.status).toBe(200);
    expect(resolved.body.ticket).toMatchObject({ status: 'resolved', priority: 'high' });
    expect(resolved.body.ticket.resolvedAt).not.toBeNull();
    expect(reopened.body.ticket.resolvedAt).toBeNull();
  });

  it('lets a customer edit the title but not the status', async () => {
    const ticket = await createTicketViaApi(app, customer.token);

    const title = await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .set(bearer(customer.token))
      .send({ title: 'Updated title' });
    const status = await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .set(bearer(customer.token))
      .send({ status: 'closed' });

    expect(title.status).toBe(200);
    expect(title.body.ticket.title).toBe('Updated title');
    expect(status.status).toBe(403);
  });

  it('lets an agent assign a ticket to themselves but not to another agent', async () => {
    const ticket = await createTicketViaApi(app, customer.token);

    const self = await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .set(bearer(agent.token))
      .send({ assigneeId: agent.user.id });
    const other = await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .set(bearer(agent.token))
      .send({ assigneeId: otherAgent.user.id });

    expect(self.status).toBe(200);
    expect(self.body.ticket.assignee).toMatchObject({ id: agent.user.id });
    expect(other.status).toBe(403);
  });

  it("stops an agent from unassigning another agent's ticket", async () => {
    const ticket = await createTicketViaApi(app, customer.token);
    await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .set(bearer(otherAgent.token))
      .send({ assigneeId: otherAgent.user.id });

    const res = await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .set(bearer(agent.token))
      .send({ assigneeId: null });

    expect(res.status).toBe(403);
  });

  it('lets an admin assign any agent, but not a customer', async () => {
    const ticket = await createTicketViaApi(app, customer.token);

    const toAgent = await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .set(bearer(admin.token))
      .send({ assigneeId: otherAgent.user.id });
    const toCustomer = await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .set(bearer(admin.token))
      .send({ assigneeId: customer.user.id });

    expect(toAgent.status).toBe(200);
    expect(toAgent.body.ticket.assignee.id).toBe(otherAgent.user.id);
    expect(toCustomer.status).toBe(400);
  });

  it('rejects an empty update', async () => {
    const ticket = await createTicketViaApi(app, customer.token);

    const res = await request(app).patch(`/api/tickets/${ticket.id}`).set(bearer(agent.token)).send({});

    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/tickets/:id', () => {
  it('lets only admins delete tickets', async () => {
    const ticket = await createTicketViaApi(app, customer.token);

    const byAgent = await request(app).delete(`/api/tickets/${ticket.id}`).set(bearer(agent.token));
    const byAdmin = await request(app).delete(`/api/tickets/${ticket.id}`).set(bearer(admin.token));
    const after = await request(app).get(`/api/tickets/${ticket.id}`).set(bearer(admin.token));

    expect(byAgent.status).toBe(403);
    expect(byAdmin.status).toBe(204);
    expect(after.status).toBe(404);
  });
});

describe('comments and internal notes', () => {
  it('hides internal notes from the customer but shows them to staff', async () => {
    const ticket = await createTicketViaApi(app, customer.token);
    const url = `/api/tickets/${ticket.id}/comments`;

    const reply = await request(app)
      .post(url)
      .set(bearer(agent.token))
      .send({ body: 'We are looking into it.' });
    const note = await request(app)
      .post(url)
      .set(bearer(agent.token))
      .send({ body: 'Probably the mail server again.', isInternal: true });

    const customerView = await request(app).get(url).set(bearer(customer.token));
    const staffView = await request(app).get(url).set(bearer(admin.token));

    expect(reply.status).toBe(201);
    expect(note.body.comment).toMatchObject({ isInternal: true, author: { id: agent.user.id } });
    expect(customerView.body.comments.map((c: { body: string }) => c.body)).toEqual([
      'We are looking into it.',
    ]);
    expect(staffView.body.comments).toHaveLength(2);
  });

  it('lets the customer reply, but not add internal notes', async () => {
    const ticket = await createTicketViaApi(app, customer.token);
    const url = `/api/tickets/${ticket.id}/comments`;

    const reply = await request(app).post(url).set(bearer(customer.token)).send({ body: 'Any news?' });
    const note = await request(app)
      .post(url)
      .set(bearer(customer.token))
      .send({ body: 'Sneaky', isInternal: true });

    expect(reply.status).toBe(201);
    expect(note.status).toBe(403);
  });

  it("blocks comments on another customer's ticket", async () => {
    const ticket = await createTicketViaApi(app, otherCustomer.token);

    const res = await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set(bearer(customer.token))
      .send({ body: 'Hello?' });

    expect(res.status).toBe(404);
  });
});
