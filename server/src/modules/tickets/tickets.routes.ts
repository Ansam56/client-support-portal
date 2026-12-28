import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as ticketsController from './tickets.controller.js';

export const ticketsRouter = Router();

// Every ticket route needs a logged-in user. Finer rules (own tickets only,
// internal notes, assignment) are checked in tickets.service.ts.
ticketsRouter.use(requireAuth);

ticketsRouter.get('/', ticketsController.list);
ticketsRouter.post('/', requireRole('customer'), ticketsController.create);
ticketsRouter.get('/:id', ticketsController.show);
ticketsRouter.patch('/:id', ticketsController.update);
ticketsRouter.delete('/:id', requireRole('admin'), ticketsController.remove);

ticketsRouter.get('/:id/comments', ticketsController.listComments);
ticketsRouter.post('/:id/comments', ticketsController.addComment);

// AI helpers for the support team
ticketsRouter.post('/:id/ai/summary', requireRole('agent', 'admin'), ticketsController.aiSummary);
ticketsRouter.post('/:id/ai/reply', requireRole('agent', 'admin'), ticketsController.aiReply);
