import { NextResponse } from "next/server";

// An expected failure with a stable code the client (or the agent) can act on,
// e.g. "restaurant_closed" or "cart_has_other_restaurant".
export class ServiceError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
    public details?: Record<string, unknown>
  ) {
    super(message);
  }
}

// Turn a ServiceError into a JSON response; anything else is a real bug, so rethrow.
export function errorResponse(err: unknown) {
  if (err instanceof ServiceError) {
    return NextResponse.json({ error: err.code, message: err.message, ...err.details }, { status: err.status });
  }
  throw err;
}