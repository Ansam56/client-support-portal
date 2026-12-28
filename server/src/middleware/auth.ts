import type { Request, RequestHandler } from 'express';
import { findUserById } from '../modules/users/users.repository.js';
import type { PublicUser, Role } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';
import { verifyToken } from '../utils/jwt.js';

/**
 * Like Laravel's `auth` middleware: requires "Authorization: Bearer <token>".
 * Verifies the JWT, loads the user from the database and puts it on req.user.
 *
 * Loading from the database (instead of trusting the role inside the token)
 * means a deleted user or a changed role takes effect immediately.
 */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw AppError.unauthorized();

  let userId: number;
  try {
    userId = Number(verifyToken(header.slice('Bearer '.length)).sub);
  } catch {
    throw AppError.unauthorized('Invalid or expired token');
  }

  const user = await findUserById(userId);
  if (!user) throw AppError.unauthorized('Invalid or expired token');

  req.user = user;
  next();
};

/**
 * Like Laravel's `role:` / `can:` middleware. Use after requireAuth:
 *   router.get('/', requireAuth, requireRole('admin'), handler)
 */
export function requireRole(...allowed: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw AppError.unauthorized();
    if (!allowed.includes(req.user.role)) throw AppError.forbidden();
    next();
  };
}

/** Returns the logged-in user in a handler that runs after requireAuth. */
export function currentUser(req: Request): PublicUser {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
}
