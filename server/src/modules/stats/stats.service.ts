import { pool } from '../../db/pool.js';
import {
  PRIORITIES,
  TICKET_STATUSES,
  type Priority,
  type TicketStatus,
} from '../../types/domain.js';

export interface DashboardStats {
  total: number;
  byStatus: Record<TicketStatus, number>;
  byPriority: Record<Priority, number>;
  unassignedOpen: number;
  /** Average hours from creation to resolution, over resolved/closed tickets. null if none yet. */
  avgResolutionHours: number | null;
}

/** Turns GROUP BY rows into an object with every key present (missing ones = 0). */
function countsByKey<K extends string>(keys: readonly K[], rows: { key: K; count: number }[]) {
  const result = Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
  for (const row of rows) result[row.key] = row.count;
  return result;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  // The database does the counting: one round trip per query, run in parallel.
  const [byStatus, byPriority, summary] = await Promise.all([
    pool.query<{ key: TicketStatus; count: number }>(
      'SELECT status AS key, count(*)::int AS count FROM tickets GROUP BY status',
    ),
    pool.query<{ key: Priority; count: number }>(
      'SELECT priority AS key, count(*)::int AS count FROM tickets GROUP BY priority',
    ),
    pool.query<{ total: number; unassignedOpen: number; avgHours: number | null }>(
      `SELECT
         count(*)::int AS total,
         count(*) FILTER (WHERE assignee_id IS NULL AND status IN ('open', 'in_progress'))::int
           AS "unassignedOpen",
         round((avg(extract(epoch FROM resolved_at - created_at)) / 3600)::numeric, 1)::float
           AS "avgHours"
       FROM tickets`,
    ),
  ]);

  const row = summary.rows[0]!;
  return {
    total: row.total,
    byStatus: countsByKey(TICKET_STATUSES, byStatus.rows),
    byPriority: countsByKey(PRIORITIES, byPriority.rows),
    unassignedOpen: row.unassignedOpen,
    avgResolutionHours: row.avgHours,
  };
}
