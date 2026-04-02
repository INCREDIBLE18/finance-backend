/**
 * PATH: src/middleware/auth.middleware.ts
 *
 * Verifies the Bearer JWT on every protected route.
 * Attaches the decoded payload to req.user so downstream
 * controllers and role guards can use it without re-decoding.
 *
 * Rejects with 401 if:
 *   - No Authorization header
 *   - Token is malformed / expired / wrong signature
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UnauthorizedError } from '../utils/errors';

interface AccessTokenPayload {
  sub: string;   // user id
  email: string;
  name: string;
  role: string;
  iat: number;
  exp: number;
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedError('No token provided');
    }

    const token = authHeader.slice(7); // Remove "Bearer " prefix

    const payload = jwt.verify(token, env.JWT.ACCESS_SECRET) as AccessTokenPayload;

    // Attach to req so role middleware and controllers can read it
    req.user = {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role as import('@prisma/client').Role,
    };

    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      next(new UnauthorizedError('Token has expired'));
    } else if (error instanceof jwt.JsonWebTokenError) {
      next(new UnauthorizedError('Invalid token'));
    } else {
      next(error);
    }
  }
}
