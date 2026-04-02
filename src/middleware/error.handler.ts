/**
 * PATH: src/middleware/error.handler.ts
 *
 * Global error handler — must be the LAST middleware registered in app.ts.
 * Express identifies it as an error handler by its 4-argument signature (err, req, res, next).
 *
 * Handles two categories:
 *   1. Operational errors (AppError subclasses) — expected, safe to expose message to client
 *   2. Unexpected errors (crashes, DB failures) — log internally, send generic 500 to client
 *
 * Also handles Prisma-specific errors so the service layer doesn't need
 * to catch and convert them manually.
 */

import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { AppError } from '../utils/errors';
import { env } from '../config/env';

export function globalErrorHandler(
  err: Error,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction
): void {
  // ── Operational errors (our own AppError subclasses) ────────
  if (err instanceof AppError && err.isOperational) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
    return;
  }

  // ── Prisma: unique constraint violation ─────────────────────
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const fields = (err.meta?.target as string[])?.join(', ') ?? 'field';
      res.status(409).json({
        success: false,
        message: `A record with this ${fields} already exists`,
      });
      return;
    }

    if (err.code === 'P2025') {
      res.status(404).json({
        success: false,
        message: 'Record not found',
      });
      return;
    }
  }

  // ── Prisma: validation error ─────────────────────────────────
  if (err instanceof Prisma.PrismaClientValidationError) {
    res.status(400).json({
      success: false,
      message: 'Invalid data provided to the database',
    });
    return;
  }

  // ── Unexpected errors ────────────────────────────────────────
  // Log full error internally; never leak stack traces to client in production
  console.error('UNEXPECTED ERROR:', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  res.status(500).json({
    success: false,
    message: 'An unexpected error occurred',
    // Only expose error detail in development
    ...(env.IS_PRODUCTION === false && { detail: err.message }),
  });
}

/**
 * 404 handler — catches any request that didn't match a route.
 * Register this BEFORE the globalErrorHandler in app.ts.
 */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route ${req.method} ${req.path} not found`, 404));
}
