/**
 * PATH: src/utils/response.ts
 *
 * Every API response — success or error — uses the same envelope shape:
 *
 *   { success, message, data?, meta?, errors? }
 *
 * This makes frontend consumption predictable and consistent across
 * all endpoints without repeating the shape in every controller.
 */

import { Response } from 'express';

// ─── Types ────────────────────────────────────────────────────

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

interface SuccessOptions<T> {
  res: Response;
  message?: string;
  data?: T;
  meta?: PaginationMeta | Record<string, unknown>;
  statusCode?: number;
}

interface ErrorOptions {
  res: Response;
  message: string;
  statusCode?: number;
  errors?: unknown;
}

// ─── Helpers ──────────────────────────────────────────────────

export function sendSuccess<T>({
  res,
  message = 'Success',
  data,
  meta,
  statusCode = 200,
}: SuccessOptions<T>): Response {
  return res.status(statusCode).json({
    success: true,
    message,
    ...(data !== undefined && { data }),
    ...(meta !== undefined && { meta }),
  });
}

export function sendError({ res, message, statusCode = 500, errors }: ErrorOptions): Response {
  return res.status(statusCode).json({
    success: false,
    message,
    ...(errors !== undefined && { errors }),
  });
}

export function sendCreated<T>({ res, message = 'Created successfully', data }: Omit<SuccessOptions<T>, 'statusCode'>): Response {
  return sendSuccess({ res, message, data, statusCode: 201 });
}

export function sendNoContent(res: Response): Response {
  return res.status(204).send();
}
