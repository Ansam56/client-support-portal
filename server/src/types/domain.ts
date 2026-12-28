// Shared domain types and allowed values. The same lists are enforced
// by CHECK constraints in the database migrations.

export const ROLES = ['customer', 'agent', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** Roles that work on tickets (the support team). */
export const STAFF_ROLES = ['agent', 'admin'] as const satisfies readonly Role[];
export const isStaff = (user: { role: Role }) => user.role === 'agent' || user.role === 'admin';

export const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** A user as we send it to clients: never includes the password hash. */
export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
}

export interface Ticket {
  id: number;
  title: string;
  description: string;
  status: TicketStatus;
  priority: Priority;
  aiSuggestedPriority: Priority | null;
  customer: { id: number; name: string; email: string };
  assignee: { id: number; name: string } | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Comment {
  id: number;
  ticketId: number;
  body: string;
  isInternal: boolean;
  author: { id: number; name: string; role: Role };
  createdAt: Date;
}

export interface Paginated<T> {
  data: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}
