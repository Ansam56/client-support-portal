import type { Request, Response } from 'express';
import { currentUser } from '../../middleware/auth.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import * as authService from './auth.service.js';

// Controllers stay thin: validate input, call the service, send the response.
// Any thrown error (ZodError, AppError) goes to the central error handler.

export async function register(req: Request, res: Response) {
  const input = registerSchema.parse(req.body);
  const result = await authService.register(input);
  res.status(201).json(result);
}

export async function login(req: Request, res: Response) {
  const { email, password } = loginSchema.parse(req.body);
  const result = await authService.login(email, password);
  res.json(result);
}

export function me(req: Request, res: Response) {
  res.json({ user: currentUser(req) });
}
