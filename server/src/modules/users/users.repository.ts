import { pool } from '../../db/pool.js';
import type { PublicUser, Role } from '../../types/domain.js';

// The repository is the only place that writes SQL for users.
// In Laravel terms, it plays the role of the Eloquent model's queries.

// Columns we return to the app, renamed from snake_case to camelCase.
const PUBLIC_COLUMNS = `id, name, email, role, created_at AS "createdAt"`;

export interface UserWithPassword extends PublicUser {
  passwordHash: string;
}

export async function findUserById(id: number): Promise<PublicUser | null> {
  const { rows } = await pool.query<PublicUser>(
    `SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/** Only used by login: the one place that needs the password hash. */
export async function findUserByEmailWithPassword(
  email: string,
): Promise<UserWithPassword | null> {
  const { rows } = await pool.query<UserWithPassword>(
    `SELECT ${PUBLIC_COLUMNS}, password_hash AS "passwordHash"
     FROM users WHERE lower(email) = lower($1)`,
    [email],
  );
  return rows[0] ?? null;
}

export async function insertUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}): Promise<PublicUser> {
  const { rows } = await pool.query<PublicUser>(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING ${PUBLIC_COLUMNS}`,
    [input.name, input.email, input.passwordHash, input.role],
  );
  return rows[0]!;
}

export async function listUsers(filter: { role?: Role }): Promise<PublicUser[]> {
  const { rows } = await pool.query<PublicUser>(
    `SELECT ${PUBLIC_COLUMNS} FROM users
     WHERE ($1::text IS NULL OR role = $1)
     ORDER BY name`,
    [filter.role ?? null],
  );
  return rows;
}
