import { isUniqueViolation } from '../../db/errors.js';
import type { PublicUser, Role } from '../../types/domain.js';
import { AppError } from '../../utils/AppError.js';
import { hashPassword } from '../../utils/password.js';
import { insertUser, listUsers } from './users.repository.js';

/** Creates a user with a hashed password. Used by register (customers) and by admins. */
export async function createUser(input: {
  name: string;
  email: string;
  password: string;
  role: Role;
}): Promise<PublicUser> {
  const passwordHash = await hashPassword(input.password);
  try {
    return await insertUser({ name: input.name, email: input.email, passwordHash, role: input.role });
  } catch (err) {
    // The unique index on lower(email) is the real guard: it also covers two
    // sign-ups with the same email arriving at the same moment.
    if (isUniqueViolation(err)) throw AppError.conflict('Email is already registered');
    throw err;
  }
}

export function getUsers(filter: { role?: Role }): Promise<PublicUser[]> {
  return listUsers(filter);
}
