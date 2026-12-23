import type { BackendErrorCode } from "./types.ts";

export interface MappedDatabaseError {
  status: number;
  code: BackendErrorCode;
  message: string;
}

interface PostgresLikeError {
  code?: string;
  message?: string;
  details?: string;
}

/**
 * Maps Supabase/PostgREST/Postgres errors into safe HTTP responses
 * without leaking SQL queries, stack traces, or internal credentials.
 */
export function mapDatabaseError(error: unknown): MappedDatabaseError {
  const err = (error ?? {}) as PostgresLikeError;
  const code = err.code ?? "";

  if (code === "23505") {
    return {
      status: 409,
      code: "DUPLICATE_RECORD",
      message:
        "A record with this name or identifier already exists in your workspace.",
    };
  }

  if (code === "23503" || code === "23514" || code === "22P02") {
    return {
      status: 400,
      code: "INVALID_INPUT",
      message: "Submitted data violated database validation constraints.",
    };
  }

  if (code === "PGRST116") {
    return {
      status: 404,
      code: "NOT_FOUND",
      message: "The requested record was not found.",
    };
  }

  if (code === "42501") {
    return {
      status: 403,
      code: "FORBIDDEN",
      message: "You do not have permission to access or modify this resource.",
    };
  }

  return {
    status: 500,
    code: "DATABASE_ERROR",
    message: "Database operation failed. Please retry shortly.",
  };
}
