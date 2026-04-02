/**
 * PATH: src/utils/errors.ts
 *
 * Custom error hierarchy.
 * All errors thrown in services/controllers extend AppError,
 * so the global error handler can distinguish "expected" errors
 * (bad input, not found, forbidden) from "unexpected" ones (crashes).
 */

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean; // true = expected, safe to expose to client

  constructor(message: string, statusCode: number, isOperational = true) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

// ─── HTTP 400 ─────────────────────────────────────────────────
export class ValidationError extends AppError {
  constructor(message = 'Validation failed') {
    super(message, 400);
  }
}

// ─── HTTP 401 ─────────────────────────────────────────────────
export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401);
  }
}

// ─── HTTP 403 ─────────────────────────────────────────────────
export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super(message, 403);
  }
}

// ─── HTTP 404 ─────────────────────────────────────────────────
export class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, 404);
  }
}

// ─── HTTP 409 ─────────────────────────────────────────────────
export class ConflictError extends AppError {
  constructor(message = 'Resource already exists') {
    super(message, 409);
  }
}

// ─── HTTP 410 ─────────────────────────────────────────────────
export class GoneError extends AppError {
  constructor(message = 'Resource has been deleted') {
    super(message, 410);
  }
}
