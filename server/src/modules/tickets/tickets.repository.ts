import { pool } from '../../db/pool.js';
import type { Priority, Ticket, TicketStatus } from '../../types/domain.js';

// All SQL for tickets lives here. Every value goes in as a $n parameter.

const TICKET_COLUMNS = `
  t.id, t.title, t.description, t.status, t.priority,
  t.ai_suggested_priority AS "aiSuggestedPriority",
  json_build_object('id', c.id, 'name', c.name, 'email', c.email) AS customer,
  CASE WHEN a.id IS NULL THEN NULL
       ELSE json_build_object('id', a.id, 'name', a.name) END AS assignee,
  t.resolved_at AS "resolvedAt", t.created_at AS "createdAt", t.updated_at AS "updatedAt"`;

const TICKET_FROM = `
  FROM tickets t
  JOIN users c ON c.id = t.customer_id
  LEFT JOIN users a ON a.id = t.assignee_id`;

// ORDER BY cannot use $n parameters, so the client picks a key and we map it
// to a fixed SQL fragment. User input never reaches the SQL string.
export const SORTS = {
  newest: 't.created_at DESC, t.id DESC',
  oldest: 't.created_at ASC, t.id ASC',
  updated: 't.updated_at DESC, t.id DESC',
  priority: `CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
             t.created_at DESC`,
} as const;
export type SortKey = keyof typeof SORTS;

export interface TicketFilters {
  customerId?: number;
  status?: TicketStatus;
  priority?: Priority;
  assignee?: number | 'unassigned';
  search?: string;
  sort: SortKey;
  page: number;
  pageSize: number;
}

/** Escapes % and _ so a search for "50%" matches the text "50%" literally. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export async function findTicketById(id: number): Promise<Ticket | null> {
  const { rows } = await pool.query<Ticket>(
    `SELECT ${TICKET_COLUMNS} ${TICKET_FROM} WHERE t.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listTickets(f: TicketFilters): Promise<{ rows: Ticket[]; total: number }> {
  // Build the WHERE clause piece by piece, keeping values in the params array.
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (value: unknown, sql: (placeholder: string) => string) => {
    params.push(value);
    where.push(sql(`$${params.length}`));
  };

  if (f.customerId !== undefined) add(f.customerId, (p) => `t.customer_id = ${p}`);
  if (f.status) add(f.status, (p) => `t.status = ${p}`);
  if (f.priority) add(f.priority, (p) => `t.priority = ${p}`);
  if (f.assignee === 'unassigned') where.push('t.assignee_id IS NULL');
  else if (f.assignee !== undefined) add(f.assignee, (p) => `t.assignee_id = ${p}`);
  if (f.search) {
    add(`%${escapeLike(f.search)}%`, (p) => `(t.title ILIKE ${p} OR t.description ILIKE ${p})`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const limit = params.length + 1;
  const offset = params.length + 2;

  // Two queries in parallel: one page of rows + the total count for pagination.
  const [data, count] = await Promise.all([
    pool.query<Ticket>(
      `SELECT ${TICKET_COLUMNS} ${TICKET_FROM} ${whereSql}
       ORDER BY ${SORTS[f.sort]}
       LIMIT $${limit} OFFSET $${offset}`,
      [...params, f.pageSize, (f.page - 1) * f.pageSize],
    ),
    pool.query<{ total: number }>(`SELECT count(*)::int AS total FROM tickets t ${whereSql}`, params),
  ]);

  return { rows: data.rows, total: count.rows[0]!.total };
}

export async function insertTicket(input: {
  title: string;
  description: string;
  priority: Priority;
  aiSuggestedPriority: Priority | null;
  customerId: number;
}): Promise<Ticket> {
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO tickets (title, description, priority, ai_suggested_priority, customer_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [input.title, input.description, input.priority, input.aiSuggestedPriority, input.customerId],
  );
  return (await findTicketById(rows[0]!.id))!;
}

export interface TicketChanges {
  title?: string;
  description?: string;
  status?: TicketStatus;
  priority?: Priority;
  assigneeId?: number | null;
}

// Maps API field names to database columns. Only these columns can ever be updated.
const UPDATABLE_COLUMNS = {
  title: 'title',
  description: 'description',
  status: 'status',
  priority: 'priority',
  assigneeId: 'assignee_id',
} as const satisfies Record<keyof TicketChanges, string>;

export async function updateTicket(id: number, changes: TicketChanges): Promise<Ticket | null> {
  const sets: string[] = [];
  const params: unknown[] = [];

  for (const [key, column] of Object.entries(UPDATABLE_COLUMNS)) {
    const value = changes[key as keyof TicketChanges];
    if (value === undefined) continue;
    params.push(value);
    sets.push(`${column} = $${params.length}`);

    // Keep resolved_at in sync with the status (used for average resolution time).
    // Note: inside SET, "status" would still be the OLD value, so we compare the
    // new value's parameter instead.
    if (key === 'status') {
      sets.push(`resolved_at = CASE WHEN $${params.length}::text IN ('resolved', 'closed')
                                    THEN COALESCE(resolved_at, now()) ELSE NULL END`);
    }
  }

  if (sets.length === 0) return findTicketById(id);

  params.push(id);
  const { rowCount } = await pool.query(
    `UPDATE tickets SET ${sets.join(', ')} WHERE id = $${params.length}`,
    params,
  );
  return rowCount ? findTicketById(id) : null;
}

export async function deleteTicket(id: number): Promise<boolean> {
  const { rowCount } = await pool.query('DELETE FROM tickets WHERE id = $1', [id]);
  return (rowCount ?? 0) > 0;
}
