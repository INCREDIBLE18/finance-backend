/**
 * PATH: src/middleware/role.middleware.ts
 *
 * Factory function that returns middleware enforcing role-based access.
 *
 * Usage in routes:
 *   router.post('/', authenticate, requireRole('ADMIN', 'ANALYST'), controller)
 *
 * Design: requireRole accepts a variadic list of allowed roles so a single
 * route can be accessible by multiple roles without duplicating middleware chains.
 */

import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

/**
 * Returns middleware that allows only the specified roles.
 * Must be used AFTER the authenticate middleware (needs req.user).
 */
export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ForbiddenError(
          `This action requires one of the following roles: ${allowedRoles.join(', ')}`
        )
      );
    }

    next();
  };
}

/**
 * Convenience middleware — requires ADMIN role only.
 * Saves repeating requireRole(Role.ADMIN) everywhere.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  requireRole(Role.ADMIN)(req, res, next);
}

/**
 * Convenience middleware — requires ANALYST or ADMIN.
 */
export function requireAnalystOrAbove(req: Request, res: Response, next: NextFunction): void {
  requireRole(Role.ANALYST, Role.ADMIN)(req, res, next);
}
