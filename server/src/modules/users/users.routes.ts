import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as usersController from './users.controller.js';

export const usersRouter = Router();

// Every route in this file is admin-only (like a Laravel route group with middleware).
usersRouter.use(requireAuth, requireRole('admin'));

usersRouter.get('/', usersController.list); // GET /api/users?role=agent
usersRouter.post('/', usersController.create); // POST /api/users
