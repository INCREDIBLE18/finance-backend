/**
 * PATH: src/types/express.d.ts
 *
 * Augments Express Request so req.user is typed everywhere
 * after the authenticate middleware runs.
 */

import { Role } from '@prisma/client';

declare module 'express-serve-static-core' {
  interface Request {
    user?: {
      id: string;
      email: string;
      name: string;
      role: Role;
    };
  }
}