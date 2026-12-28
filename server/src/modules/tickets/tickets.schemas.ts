import { z } from 'zod';
import { PRIORITIES, TICKET_STATUSES } from '../../types/domain.js';
import { SORTS } from './tickets.repository.js';

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const createTicketSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
  description: z.string().trim().min(5, 'Please describe the problem').max(5000),
  // Optional: when missing, the suggested priority (AI or rules) is used.
  priority: z.enum(PRIORITIES).optional(),
});

export const updateTicketSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().min(5).max(5000),
    status: z.enum(TICKET_STATUSES),
    priority: z.enum(PRIORITIES),
    assigneeId: z.number().int().positive().nullable(), // null = unassign
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to update');

// Query strings arrive as text, so numbers use z.coerce.
export const listTicketsQuerySchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  // "me", "unassigned" or an agent id
  assignee: z
    .union([z.literal('me'), z.literal('unassigned'), z.coerce.number().int().positive()])
    .optional(),
  search: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((s) => s || undefined),
  sort: z.enum(Object.keys(SORTS) as [keyof typeof SORTS]).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});
export type ListTicketsQuery = z.infer<typeof listTicketsQuerySchema>;

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(5000),
  isInternal: z.boolean().default(false),
});
