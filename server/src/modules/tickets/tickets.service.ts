import {
  isStaff,
  type Comment,
  type Paginated,
  type Priority,
  type PublicUser,
  type Ticket,
} from '../../types/domain.js';
import { AppError } from '../../utils/AppError.js';
import { insertComment, listComments } from '../comments/comments.repository.js';
import { findUserById } from '../users/users.repository.js';
import * as repo from './tickets.repository.js';
import type { ListTicketsQuery } from './tickets.schemas.js';

// The service holds the business rules: who may see and change what.
// (In Laravel these checks would usually live in a Policy class.)

/**
 * Loads a ticket the user is allowed to see.
 * A customer asking for someone else's ticket gets 404, not 403,
 * so they cannot even learn that the ticket exists.
 */
export async function getTicketForUser(id: number, user: PublicUser): Promise<Ticket> {
  const ticket = await repo.findTicketById(id);
  if (!ticket || (!isStaff(user) && ticket.customer.id !== user.id)) {
    throw AppError.notFound('Ticket not found');
  }
  return ticket;
}

export async function listTicketsForUser(
  user: PublicUser,
  query: ListTicketsQuery,
): Promise<Paginated<Ticket>> {
  const { rows, total } = await repo.listTickets({
    ...query,
    assignee: query.assignee === 'me' ? user.id : query.assignee,
    // Customers only ever see their own tickets, whatever filters they send.
    customerId: isStaff(user) ? undefined : user.id,
  });

  return {
    data: rows,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    },
  };
}

export function createTicket(
  customer: PublicUser,
  input: { title: string; description: string; priority?: Priority },
  suggestedPriority: Priority | null = null,
): Promise<Ticket> {
  return repo.insertTicket({
    title: input.title,
    description: input.description,
    priority: input.priority ?? suggestedPriority ?? 'medium',
    aiSuggestedPriority: suggestedPriority,
    customerId: customer.id,
  });
}

export async function updateTicketForUser(
  id: number,
  user: PublicUser,
  changes: repo.TicketChanges,
): Promise<Ticket> {
  const ticket = await getTicketForUser(id, user);

  if (user.role === 'customer') {
    if (
      changes.status !== undefined ||
      changes.priority !== undefined ||
      changes.assigneeId !== undefined
    ) {
      throw AppError.forbidden('Customers can only edit the title and description');
    }
    if (ticket.status === 'closed') throw AppError.conflict('Closed tickets cannot be edited');
  }

  if (changes.assigneeId !== undefined) {
    await checkAssignment(ticket, user, changes.assigneeId);
  }

  const updated = await repo.updateTicket(id, changes);
  if (!updated) throw AppError.notFound('Ticket not found');
  return updated;
}

/** Agents may take a ticket or release their own; admins may assign anyone on the team. */
async function checkAssignment(ticket: Ticket, user: PublicUser, assigneeId: number | null) {
  if (user.role === 'agent') {
    if (assigneeId !== null && assigneeId !== user.id) {
      throw AppError.forbidden('Agents can only assign tickets to themselves');
    }
    if (assigneeId === null && ticket.assignee && ticket.assignee.id !== user.id) {
      throw AppError.forbidden("Agents cannot unassign another agent's ticket");
    }
  }

  if (assigneeId !== null) {
    const assignee = await findUserById(assigneeId);
    if (!assignee || !isStaff(assignee)) {
      throw AppError.badRequest('Tickets can only be assigned to an agent or admin');
    }
  }
}

export async function deleteTicket(id: number): Promise<void> {
  const deleted = await repo.deleteTicket(id);
  if (!deleted) throw AppError.notFound('Ticket not found');
}

export async function getCommentsForUser(ticketId: number, user: PublicUser): Promise<Comment[]> {
  await getTicketForUser(ticketId, user);
  return listComments(ticketId, isStaff(user));
}

export async function addComment(
  ticketId: number,
  user: PublicUser,
  input: { body: string; isInternal: boolean },
): Promise<Comment> {
  await getTicketForUser(ticketId, user);
  if (input.isInternal && !isStaff(user)) {
    throw AppError.forbidden('Only agents and admins can add internal notes');
  }
  return insertComment({ ticketId, authorId: user.id, ...input });
}
