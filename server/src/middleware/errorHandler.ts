import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError, z } from 'zod';
import { AppError } from '../utils/AppError.js';

/** Runs when no route matched the request. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

/**
 * Central error handler. Express recognises it as an error handler
 * because it takes four arguments (err, req, res, next).
 *
 * Every error response has the same shape:
 *   { "error": { "message": "...", "details": ... } }
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  // Validation errors from Zod -> 400 with per-field messages
  if (err instanceof ZodError) {
    res.status(400).json({
      error: { message: 'Validation failed', details: z.flattenError(err).fieldErrors },
    });
    return;
  }

  // Errors we threw on purpose
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: { message: err.message, ...(err.details !== undefined && { details: err.details }) },
    });
    return;
  }

  // Malformed JSON body sent by the client
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: { message: 'Invalid JSON body' } });
    return;
  }

  // Anything else is a bug: log it, but never leak internals to the client.
  if (process.env.NODE_ENV !== 'test') console.error(err);
  res.status(500).json({ error: { message: 'Internal server error' } });
};
