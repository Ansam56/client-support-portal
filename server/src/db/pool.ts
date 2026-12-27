import pg from 'pg';
import { env } from '../config/env.js';

/**
 * One shared connection pool for the whole app.
 * pool.query() borrows a connection, runs the query and gives it back.
 * Always pass values as $1, $2... parameters, never by string concatenation:
 * that is what protects us from SQL injection.
 */
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
});

// An idle connection can drop (e.g. the database restarts). Log it instead of crashing.
pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client', err);
});
