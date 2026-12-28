import type { PublicUser } from '../../types/domain.js';
import { AppError } from '../../utils/AppError.js';
import { signToken } from '../../utils/jwt.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { findUserByEmailWithPassword } from '../users/users.repository.js';
import { createUser } from '../users/users.service.js';

export interface AuthResult {
  user: PublicUser;
  token: string;
}

/** Public sign-up always creates a customer. Staff accounts are created by an admin. */
export async function register(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResult> {
  const user = await createUser({ ...input, role: 'customer' });
  return { user, token: signToken(user) };
}

// Hash of a random string, compared against when the email does not exist,
// so "unknown email" takes as long as "wrong password" (no timing hint).
let dummyHash: Promise<string> | undefined;

export async function login(email: string, password: string): Promise<AuthResult> {
  const found = await findUserByEmailWithPassword(email);

  dummyHash ??= hashPassword('dummy-password-for-timing');
  const passwordOk = await verifyPassword(password, found?.passwordHash ?? (await dummyHash));

  // Same message for both cases, so attackers cannot discover which emails exist.
  if (!found || !passwordOk) throw AppError.unauthorized('Invalid email or password');

  const { passwordHash: _omit, ...user } = found;
  return { user, token: signToken(user) };
}
