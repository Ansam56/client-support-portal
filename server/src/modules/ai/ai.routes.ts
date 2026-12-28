import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { createTicketSchema } from '../tickets/tickets.schemas.js';
import { isAiEnabled, suggestPriority } from './ai.service.js';

export const aiRouter = Router();

aiRouter.use(requireAuth);

// GET /api/ai/status - lets the UI show whether real AI or the rules are active.
aiRouter.get('/status', (_req, res) => {
  res.json({ enabled: isAiEnabled() });
});

// POST /api/ai/priority - live priority suggestion while a customer fills in the form.
aiRouter.post('/priority', async (req, res) => {
  const { title, description } = createTicketSchema
    .pick({ title: true, description: true })
    .parse(req.body);
  res.json({ suggestion: await suggestPriority(title, description) });
});
