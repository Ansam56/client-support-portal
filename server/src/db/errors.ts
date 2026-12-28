// Helpers to recognise specific PostgreSQL errors by their standard error code.

function hasCode(err: unknown, code: string): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === code;
}

export const isUniqueViolation = (err: unknown) => hasCode(err, '23505');
export const isForeignKeyViolation = (err: unknown) => hasCode(err, '23503');
