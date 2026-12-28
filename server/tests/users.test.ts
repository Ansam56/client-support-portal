import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { bearer, createUserWithToken } from './helpers/auth.js';
import { resetDb } from './helpers/db.js';

const app = createApp();

beforeEach(resetDb);

const newAgent = { name: 'New Agent', email: 'new.agent@example.com', password: 'agentpass1' };

describe('admin user management (RBAC)', () => {
  it('lets an admin create an agent who can then log in', async () => {
    const admin = await createUserWithToken('admin');

    const created = await request(app).post('/api/users').set(bearer(admin.token)).send(newAgent);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: newAgent.email, password: newAgent.password });

    expect(created.status).toBe(201);
    expect(created.body.user.role).toBe('agent');
    expect(login.status).toBe(200);
  });

  it('lets an admin list users filtered by role', async () => {
    const admin = await createUserWithToken('admin');
    await createUserWithToken('agent');
    await createUserWithToken('customer');

    const res = await request(app).get('/api/users?role=agent').set(bearer(admin.token));

    expect(res.status).toBe(200);
    expect(res.body.users).toHaveLength(1);
    expect(res.body.users[0].role).toBe('agent');
  });

  it.each(['customer', 'agent'] as const)('forbids a %s from creating users', async (role) => {
    const { token } = await createUserWithToken(role);

    const res = await request(app).post('/api/users').set(bearer(token)).send(newAgent);

    expect(res.status).toBe(403);
  });

  it('forbids a customer from listing users', async () => {
    const { token } = await createUserWithToken('customer');

    const res = await request(app).get('/api/users').set(bearer(token));

    expect(res.status).toBe(403);
  });

  it('requires authentication', async () => {
    const res = await request(app).get('/api/users');

    expect(res.status).toBe(401);
  });

  it('rejects an invalid role filter', async () => {
    const admin = await createUserWithToken('admin');

    const res = await request(app).get('/api/users?role=superuser').set(bearer(admin.token));

    expect(res.status).toBe(400);
  });
});
