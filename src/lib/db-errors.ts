// Postgres error code for a unique constraint violation
const UNIQUE_VIOLATION = "23505";

// Drizzle wraps the driver's error, so the code can be on the error itself
// or on its cause
export function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === UNIQUE_VIOLATION || e?.cause?.code === UNIQUE_VIOLATION;
}