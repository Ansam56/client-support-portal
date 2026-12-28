// Shared domain types and allowed values. The same lists are enforced
// by CHECK constraints in the database migrations.

export const ROLES = ['customer', 'agent', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** Roles that work on tickets (the support team). */
export const STAFF_ROLES = ['agent', 'admin'] as const satisfies readonly Role[];

/** A user as we send it to clients: never includes the password hash. */
export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
}
