import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

/** Hashes a password with bcrypt (salt is generated and stored inside the hash). */
export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, env.BCRYPT_ROUNDS);
}

/** Checks a password against a stored bcrypt hash. */
export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
