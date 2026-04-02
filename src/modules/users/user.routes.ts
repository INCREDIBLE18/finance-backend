/**
 * PATH: src/modules/users/user.routes.ts
 *
 * Route-level RBAC is explicit and readable:
 *   - /me routes  → any authenticated user
 *   - all others  → ADMIN only
 *
 * Mounted at /api/users in app.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireAdmin } from '../../middleware/role.middleware';
import { validate } from '../../middleware/validate';
import {
  updateProfileSchema,
  adminUpdateUserSchema,
  assignRoleSchema,
  setStatusSchema,
  listUsersQuerySchema,
} from './user.schema';
import * as userController from './user.controller';

const router = Router();

// All user routes require authentication
router.use(authenticate);

// ── Self-service routes (all authenticated users) ─────────────

/**
 * @route   GET /api/users/me/profile
 * @access  All roles
 */
router.get('/me/profile', userController.getMyProfile);

/**
 * @route   PATCH /api/users/me/profile
 * @access  All roles
 */
router.patch(
  '/me/profile',
  validate(updateProfileSchema),
  userController.updateMyProfile
);

// ── Admin-only routes ─────────────────────────────────────────
// requireAdmin middleware applied to every route below this line

/**
 * @route   GET /api/users
 * @desc    List all users with optional filters and pagination
 * @access  Admin
 */
router.get(
  '/',
  requireAdmin,
  validate(listUsersQuerySchema, 'query'),
  userController.listUsers
);

/**
 * @route   GET /api/users/:id
 * @access  Admin
 */
router.get('/:id', requireAdmin, userController.getUserById);

/**
 * @route   PATCH /api/users/:id
 * @desc    Update a user's basic info (name)
 * @access  Admin
 */
router.patch(
  '/:id',
  requireAdmin,
  validate(adminUpdateUserSchema),
  userController.adminUpdateUser
);

/**
 * @route   PATCH /api/users/:id/role
 * @desc    Change a user's role
 * @access  Admin
 */
router.patch(
  '/:id/role',
  requireAdmin,
  validate(assignRoleSchema),
  userController.assignRole
);

/**
 * @route   PATCH /api/users/:id/status
 * @desc    Activate or deactivate a user
 * @access  Admin
 */
router.patch(
  '/:id/status',
  requireAdmin,
  validate(setStatusSchema),
  userController.setUserStatus
);

/**
 * @route   DELETE /api/users/:id
 * @access  Admin
 */
router.delete('/:id', requireAdmin, userController.deleteUser);

export default router;
