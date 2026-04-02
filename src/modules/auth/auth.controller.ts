/**
 * PATH: src/modules/auth/auth.controller.ts
 *
 * Thin HTTP layer — no business logic here.
 * Each method:
 *   1. Extracts validated data from req (already clean after validate middleware)
 *   2. Calls the service
 *   3. Sends a standardized response
 *
 * All try/catch is handled by the asyncHandler wrapper and global error handler.
 */

import { Request, Response, NextFunction } from 'express';
import * as authService from './auth.service';
import { sendSuccess, sendCreated } from '../../utils/response';
import type { RegisterInput, LoginInput, RefreshInput } from './auth.schema';

// Wraps async controllers to forward errors to the global error handler
// instead of needing try/catch in every single controller method
const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };

// ─── POST /auth/register ──────────────────────────────────────

export const register = asyncHandler(async (req, res) => {
  const input = req.body as RegisterInput;
  const result = await authService.register(input);

  sendCreated({
    res,
    message: 'Account created successfully',
    data: {
      user: result.user,
      tokens: result.tokens,
    },
  });
});

// ─── POST /auth/login ─────────────────────────────────────────

export const login = asyncHandler(async (req, res) => {
  const input = req.body as LoginInput;
  const result = await authService.login(input);

  sendSuccess({
    res,
    message: 'Login successful',
    data: {
      user: result.user,
      tokens: result.tokens,
    },
  });
});

// ─── POST /auth/refresh ───────────────────────────────────────

export const refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body as RefreshInput;
  const tokens = await authService.refresh(refreshToken);

  sendSuccess({
    res,
    message: 'Tokens refreshed',
    data: { tokens },
  });
});

// ─── POST /auth/logout ────────────────────────────────────────

export const logout = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body as RefreshInput;
  await authService.logout(refreshToken);

  sendSuccess({ res, message: 'Logged out successfully' });
});

// ─── GET /auth/me ─────────────────────────────────────────────
// Requires authenticate middleware

export const getMe = asyncHandler(async (req, res) => {
  // req.user is guaranteed by the authenticate middleware
  const user = await authService.getMe(req.user!.id);

  sendSuccess({
    res,
    message: 'Profile fetched',
    data: { user },
  });
});
