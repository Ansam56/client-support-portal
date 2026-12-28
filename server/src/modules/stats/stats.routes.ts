import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { getDashboardStats } from './stats.service.js';

export const statsRouter = Router();

// GET /api/stats - dashboard numbers for the support team.
statsRouter.get('/', requireAuth, requireRole('agent', 'admin'), async (_req, res) => {
  res.json({ stats: await getDashboardStats() });
});
