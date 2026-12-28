import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { suggestPriorityByRules } from '../src/modules/ai/ai.rules.js';
import { bearer, createUserWithToken } from './helpers/auth.js';
import { resetDb } from './helpers/db.js';
import { createTicketViaApi } from './helpers/tickets.js';

const app = createApp();

describe('rule-based priority', () => {
  it.each([
    ['Production is down', 'Nobody can log in', 'urgent'],
    ['Payment failed', 'My card was declined', 'high'],
    ['Quick question', 'How do I export my data?', 'low'],
    ['Change my address', 'Please update my postal address', 'medium'],
  ])('"%s" -> %s', (title, description, expected) => {
    expect(suggestPriorityByRules(title, description).priority).toBe(expected);
  });
});

describe('AI endpoints (rule-based fallback, no API key in tests)', () => {
  beforeEach(resetDb);

  it('auto-suggests the priority when a customer does not choose one', async () => {
    const customer = await createUserWithToken('customer');

    const res = await request(app)
      .post('/api/tickets')
      .set(bearer(customer.token))
      .send({ title: 'Site is down', description: 'Our production site shows a 500 error.' });

    expect(res.status).toBe(201);
    expect(res.body.ticket).toMatchObject({ priority: 'urgent', aiSuggestedPriority: 'urgent' });
    expect(res.body.prioritySuggestion.source).toBe('rules');
  });

  it("keeps the customer's choice but still records the suggestion", async () => {
    const customer = await createUserWithToken('customer');

    const res = await request(app)
      .post('/api/tickets')
      .set(bearer(customer.token))
      .send({ title: 'Site is down', description: 'Production is broken.', priority: 'low' });

    expect(res.body.ticket).toMatchObject({ priority: 'low', aiSuggestedPriority: 'urgent' });
  });

  it('suggests a priority for a draft ticket', async () => {
    const customer = await createUserWithToken('customer');

    const res = await request(app)
      .post('/api/ai/priority')
      .set(bearer(customer.token))
      .send({ title: 'Refund please', description: 'I was charged twice this month.' });

    expect(res.status).toBe(200);
    expect(res.body.suggestion).toMatchObject({ priority: 'high', source: 'rules' });
  });

  it('reports whether real AI is enabled', async () => {
    const customer = await createUserWithToken('customer');

    const res = await request(app).get('/api/ai/status').set(bearer(customer.token));

    expect(res.body).toEqual({ enabled: false });
  });

  it('summarises a ticket for staff', async () => {
    const customer = await createUserWithToken('customer');
    const agent = await createUserWithToken('agent');
    const ticket = await createTicketViaApi(app, customer.token, {
      description: 'The export button does nothing. I tried Chrome and Firefox.',
    });
    await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set(bearer(agent.token))
      .send({ body: 'Thanks, we are checking.' });

    const res = await request(app).post(`/api/tickets/${ticket.id}/ai/summary`).set(bearer(agent.token));

    expect(res.status).toBe(200);
    expect(res.body.summary.source).toBe('rules');
    expect(res.body.summary.summary).toContain('The export button does nothing.');
    expect(res.body.summary.keyPoints.length).toBeGreaterThan(0);
  });

  it('suggests a reply addressed to the customer and signed by the agent', async () => {
    const customer = await createUserWithToken('customer');
    const agent = await createUserWithToken('agent');
    const ticket = await createTicketViaApi(app, customer.token);

    const res = await request(app).post(`/api/tickets/${ticket.id}/ai/reply`).set(bearer(agent.token));

    expect(res.status).toBe(200);
    expect(res.body.suggestion.reply).toContain(`Hi ${customer.user.name.split(' ')[0]}`);
    expect(res.body.suggestion.reply).toContain(agent.user.name);
  });

  it('does not offer ticket AI tools to customers', async () => {
    const customer = await createUserWithToken('customer');
    const ticket = await createTicketViaApi(app, customer.token);

    const res = await request(app)
      .post(`/api/tickets/${ticket.id}/ai/summary`)
      .set(bearer(customer.token));

    expect(res.status).toBe(403);
  });
});
