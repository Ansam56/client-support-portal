import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { aiRouter } from './modules/ai/ai.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { statsRouter } from './modules/stats/stats.routes.js';
import { ticketsRouter } from './modules/tickets/tickets.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { healthRouter } from './routes/health.routes.js';

/**
 * Builds the Express app without starting it.
 * server.ts calls listen(); tests pass the app straight to Supertest.
 */
export function createApp() {
  const app = express();

  // 1. Global middleware (runs on every request, in this order)
  app.use(helmet()); // security headers
  app.use(cors({ origin: env.CORS_ORIGIN }));
  app.use(express.json({ limit: '100kb' })); // parse JSON bodies into req.body

  // 2. Routes
  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/tickets', ticketsRouter);
  app.use('/api/stats', statsRouter);
  app.use('/api/ai', aiRouter);

  // 3. Fallbacks: must come after all routes
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
