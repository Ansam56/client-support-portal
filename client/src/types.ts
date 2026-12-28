// Types matching the API's JSON responses.

export type Role = 'customer' | 'agent' | 'admin';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export const STATUSES: TicketStatus[] = ['open', 'in_progress', 'resolved', 'closed'];
export const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent'];
export const ROLES: Role[] = ['customer', 'agent', 'admin'];

export const isStaff = (user: { role: Role } | null | undefined) =>
  user?.role === 'agent' || user?.role === 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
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
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  id: number;
  ticketId: number;
  body: string;
  isInternal: boolean;
  author: { id: number; name: string; role: Role };
  createdAt: string;
}

export interface Paginated<T> {
  data: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface TicketQuery {
  status?: TicketStatus;
  priority?: Priority;
  assignee?: string;
  search?: string;
  sort?: 'newest' | 'oldest' | 'updated' | 'priority';
  page?: number;
  pageSize?: number;
}

export interface Stats {
  total: number;
  byStatus: Record<TicketStatus, number>;
  byPriority: Record<Priority, number>;
  unassignedOpen: number;
  avgResolutionHours: number | null;
}

export type AiSource = 'ai' | 'rules';
export interface PrioritySuggestion {
  priority: Priority;
  reason: string;
  source: AiSource;
}
export interface TicketSummary {
  summary: string;
  keyPoints: string[];
  source: AiSource;
}
export interface ReplySuggestion {
  reply: string;
  source: AiSource;
}
