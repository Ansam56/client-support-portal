import { createUser } from '../../src/modules/users/users.service.js';
import type { Role } from '../../src/types/domain.js';
import { signToken } from '../../src/utils/jwt.js';

export const TEST_PASSWORD = 'correct-horse-battery';

let counter = 0;

/** Creates a real user (hashed password) and returns it with a valid JWT. */
export async function createUserWithToken(role: Role = 'customer') {
  counter += 1;
  const user = await createUser({
    name: `${role} ${counter}`,
    email: `${role}${counter}@example.com`,
    password: TEST_PASSWORD,
    role,
  });
  return { user, token: signToken(user) };
}

/** Header object for Supertest: .set(bearer(token)) */
export function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}
