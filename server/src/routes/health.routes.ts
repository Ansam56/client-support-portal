import { Router } from 'express';

export const healthRouter = Router();

// GET /api/health - used by Docker, CI and uptime checks.
healthRouter.get('/', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});
