import { pool } from '../../db/pool.js';
import type { Comment } from '../../types/domain.js';

const COMMENT_COLUMNS = `
  cm.id, cm.ticket_id AS "ticketId", cm.body, cm.is_internal AS "isInternal",
  json_build_object('id', u.id, 'name', u.name, 'role', u.role) AS author,
  cm.created_at AS "createdAt"`;

/** Lists a ticket's comments oldest-first. Internal notes only when includeInternal is true. */
export async function listComments(ticketId: number, includeInternal: boolean): Promise<Comment[]> {
  const { rows } = await pool.query<Comment>(
    `SELECT ${COMMENT_COLUMNS}
     FROM comments cm JOIN users u ON u.id = cm.author_id
     WHERE cm.ticket_id = $1 AND ($2 OR cm.is_internal = false)
     ORDER BY cm.created_at, cm.id`,
    [ticketId, includeInternal],
  );
  return rows;
}

export async function insertComment(input: {
  ticketId: number;
  authorId: number;
  body: string;
  isInternal: boolean;
}): Promise<Comment> {
  const { rows } = await pool.query<Comment>(
    `WITH inserted AS (
       INSERT INTO comments (ticket_id, author_id, body, is_internal)
       VALUES ($1, $2, $3, $4) RETURNING *
     )
     SELECT ${COMMENT_COLUMNS} FROM inserted cm JOIN users u ON u.id = cm.author_id`,
    [input.ticketId, input.authorId, input.body, input.isInternal],
  );
  return rows[0]!;
}
