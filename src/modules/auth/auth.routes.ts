/**
 * PATH: src/modules/auth/auth.routes.ts
 *
 * Auth routes. Each route reads like a policy statement:
 *   METHOD path → [validate input] → [authenticate?] → controller
 *
 * Mounted at /api/auth in app.ts
 */

import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth.middleware';
import { registerSchema, loginSchema, refreshSchema } from './auth.schema';
import * as authController from './auth.controller';

const router = Router();

/**
 * @route   POST /api/auth/register
 * @desc    Create a new account (defaults to VIEWER role)
 * @access  Public
 */
router.post('/register', validate(registerSchema), authController.register);

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate and receive access + refresh tokens
 * @access  Public
 */
router.post('/login', validate(loginSchema), authController.login);

/**
 * @route   POST /api/auth/refresh
 * @desc    Exchange a valid refresh token for a new token pair (rotation)
 * @access  Public (uses refresh token instead of access token)
 */
router.post('/refresh', validate(refreshSchema), authController.refresh);

/**
 * @route   POST /api/auth/logout
 * @desc    Invalidate the refresh token for this device
 * @access  Public (only needs the refresh token, not an access token)
 */
router.post('/logout', validate(refreshSchema), authController.logout);

/**
 * @route   GET /api/auth/me
 * @desc    Get current user's profile
 * @access  Protected — all roles
 */
router.get('/me', authenticate, authController.getMe);

export default router;
