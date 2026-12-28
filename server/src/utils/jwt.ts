import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { Role } from '../types/domain.js';

export interface TokenPayload {
  sub: string; // the user id ("subject" is the standard JWT claim name)
  role: Role;
}

/** Creates a signed JWT. Anyone can read its contents, but only we can create a valid one. */
export function signToken(user: { id: number; role: Role }): string {
  return jwt.sign({ role: user.role }, env.JWT_SECRET, {
    subject: String(user.id),
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

/**
 * Verifies signature and expiry. Throws if the token is invalid.
 * We pin the algorithm so a forged token cannot pick a weaker one.
 */
export function verifyToken(token: string): TokenPayload {
  const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
  if (typeof payload === 'string' || !payload.sub) {
    throw new Error('Unexpected token payload');
  }
  return { sub: payload.sub, role: payload.role as Role };
}
