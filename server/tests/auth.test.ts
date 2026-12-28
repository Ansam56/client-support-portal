import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { pool } from '../src/db/pool.js';
import { bearer, createUserWithToken, TEST_PASSWORD } from './helpers/auth.js';
import { resetDb } from './helpers/db.js';

const app = createApp();

beforeEach(resetDb);

describe('POST /api/auth/register', () => {
  const valid = { name: 'Ana', email: 'Ana@Example.com', password: 'supersecret' };

  it('creates a customer and returns a token', async () => {
    const res = await request(app).post('/api/auth/register').send(valid);

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ name: 'Ana', email: 'ana@example.com', role: 'customer' });
  });

  it('never returns or stores the plain password', async () => {
    const res = await request(app).post('/api/auth/register').send(valid);
    const { rows } = await pool.query('SELECT password_hash FROM users WHERE id = $1', [
      res.body.user.id,
    ]);

    expect(JSON.stringify(res.body)).not.toContain('password');
    expect(rows[0].password_hash).not.toBe(valid.password);
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/); // bcrypt format
  });

  it('ignores a role sent by the client (no self-promotion to admin)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...valid, role: 'admin' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('customer');
  });

  it('returns 409 when the email is taken, whatever its case', async () => {
    await request(app).post('/api/auth/register').send(valid);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...valid, email: 'ANA@example.com' });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('Email is already registered');
  });

  it('returns 400 with field errors for invalid input', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: '', email: 'not-an-email', password: 'short' });

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.details)).toEqual(
      expect.arrayContaining(['name', 'email', 'password']),
    );
  });
});

describe('POST /api/auth/login', () => {
  it('returns a token for correct credentials (email is case-insensitive)', async () => {
    const { user } = await createUserWithToken('agent');

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email.toUpperCase(), password: TEST_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ id: user.id, role: 'agent' });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('returns the same 401 for a wrong password and an unknown email', async () => {
    const { user } = await createUserWithToken();

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'wrong-password' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'wrong-password' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user for a valid token', async () => {
    const { user, token } = await createUserWithToken();

    const res = await request(app).get('/api/auth/me').set(bearer(token));

    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
  });

  it('returns 401 for a tampered token', async () => {
    const { token } = await createUserWithToken();

    const res = await request(app)
      .get('/api/auth/me')
      .set(bearer(token.slice(0, -2) + 'xx'));

    expect(res.status).toBe(401);
  });

  it('returns 401 for an expired token', async () => {
    const { user } = await createUserWithToken();
    const expired = jwt.sign(
      { role: user.role, exp: Math.floor(Date.now() / 1000) - 60 },
      env.JWT_SECRET,
      { subject: String(user.id) },
    );

    const res = await request(app).get('/api/auth/me').set(bearer(expired));

    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid or expired token');
  });

  it('returns 401 when the user was deleted after the token was issued', async () => {
    const { user, token } = await createUserWithToken();
    await pool.query('DELETE FROM users WHERE id = $1', [user.id]);

    const res = await request(app).get('/api/auth/me').set(bearer(token));

    expect(res.status).toBe(401);
  });
});
