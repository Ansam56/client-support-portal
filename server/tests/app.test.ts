import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { AppError } from '../src/utils/AppError.js';

describe('GET /api/health', () => {
  it('returns 200 and reports the database as up', async () => {
    const res = await request(createApp()).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'up' });
  });
});

describe('unknown routes', () => {
  it('return 404 in the standard error shape', async () => {
    const res = await request(createApp()).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { message: 'Route GET /api/does-not-exist not found' } });
  });
});

describe('error handler', () => {
  // A tiny app with routes that throw, so we can test each branch.
  // These handlers are async: Express 5 forwards rejected promises to the error handler.
  const app = express();
  app.use(express.json());
  app.get('/app-error', async () => {
    throw AppError.forbidden('Agents only');
  });
  app.post('/zod-error', async (req) => {
    z.object({ title: z.string().min(3) }).parse(req.body);
  });
  app.get('/crash', async () => {
    throw new Error('database password is hunter2');
  });
  app.use(errorHandler);

  it('maps AppError to its status code', async () => {
    const res = await request(app).get('/app-error');

    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe('Agents only');
  });

  it('maps ZodError to 400 with field details', async () => {
    const res = await request(app).post('/zod-error').send({ title: 'x' });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Validation failed');
    expect(res.body.error.details.title).toBeDefined();
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/zod-error')
      .set('Content-Type', 'application/json')
      .send('{"title": ');

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Invalid JSON body');
  });

  it('hides internal error messages behind a generic 500', async () => {
    const res = await request(app).get('/crash');

    expect(res.status).toBe(500);
    expect(res.body.error.message).toBe('Internal server error');
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
  });
});
