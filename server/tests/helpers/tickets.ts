import request from 'supertest';
import type { Express } from 'express';
import { bearer } from './auth.js';

/** Creates a ticket through the API as the given customer and returns it. */
export async function createTicketViaApi(
  app: Express,
  token: string,
  overrides: Partial<{ title: string; description: string; priority: string }> = {},
) {
  const res = await request(app)
    .post('/api/tickets')
    .set(bearer(token))
    .send({
      title: 'Cannot reset my password',
      description: 'The reset email never arrives.',
      priority: 'medium',
      ...overrides,
    });
  if (res.status !== 201) throw new Error(`Ticket creation failed: ${JSON.stringify(res.body)}`);
  return res.body.ticket as { id: number; status: string; priority: string };
}
