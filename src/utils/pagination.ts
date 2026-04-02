/**
 * PATH: src/utils/pagination.ts
 *
 * Reusable pagination helpers.
 * Parses query params → Prisma skip/take args → response meta object.
 */

import { Request } from 'express';

export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
  take: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/**
 * Extracts and validates pagination params from query string.
 * Falls back to sane defaults if values are missing or invalid.
 */
export function parsePagination(req: Request): PaginationParams {
  const rawPage = parseInt(req.query['page'] as string, 10);
  const rawLimit = parseInt(req.query['limit'] as string, 10);

  const page = isNaN(rawPage) || rawPage < 1 ? DEFAULT_PAGE : rawPage;
  const limit = isNaN(rawLimit) || rawLimit < 1 ? DEFAULT_LIMIT : Math.min(rawLimit, MAX_LIMIT);

  return {
    page,
    limit,
    skip: (page - 1) * limit,
    take: limit,
  };
}

/**
 * Builds the meta object to attach to paginated responses.
 */
export function buildPaginationMeta(
  total: number,
  { page, limit }: Pick<PaginationParams, 'page' | 'limit'>
): PaginationMeta {
  const totalPages = Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}
