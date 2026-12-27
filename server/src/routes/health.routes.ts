import { Router } from 'express';
import { pool } from '../db/pool.js';

export const healthRouter = Router();

// GET /api/health - used by Docker, CI and uptime checks.
// Returns 503 when the database is unreachable, so a load balancer stops sending traffic.
healthRouter.get('/', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'up', uptime: process.uptime() });
  } catch {
    res.status(503).json({ status: 'error', database: 'down' });
  }
});
