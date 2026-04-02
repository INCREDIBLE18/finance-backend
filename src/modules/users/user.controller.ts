/**
 * PATH: src/modules/users/user.controller.ts
 */

import { Request, Response, NextFunction } from 'express';
import * as userService from './user.service';
import { sendSuccess, sendCreated, sendNoContent } from '../../utils/response';
import type {
  UpdateProfileInput,
  AdminUpdateUserInput,
  AssignRoleInput,
  SetStatusInput,
  ListUsersQuery,
} from './user.schema';

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };

// ─── GET /users  (Admin only) ─────────────────────────────────

export const listUsers = asyncHandler(async (req, res) => {
  const query = req.query as unknown as ListUsersQuery;
  const result = await userService.listUsers(query, req.user!.id);

  sendSuccess({
    res,
    message: 'Users fetched',
    data: { users: result.users },
    meta: result.meta,
  });
});

// ─── GET /users/:id  (Admin only) ────────────────────────────

export const getUserById = asyncHandler(async (req, res) => {
  const user = await userService.getUserById(req.params['id']!);
  sendSuccess({ res, message: 'User fetched', data: { user } });
});

// ─── GET /users/me/profile  (All roles — own profile) ────────

export const getMyProfile = asyncHandler(async (req, res) => {
  const user = await userService.getUserById(req.user!.id);
  sendSuccess({ res, message: 'Profile fetched', data: { user } });
});

// ─── PATCH /users/me/profile  (All roles — own profile) ──────

export const updateMyProfile = asyncHandler(async (req, res) => {
  const input = req.body as UpdateProfileInput;
  const user = await userService.updateProfile(req.user!.id, input);
  sendSuccess({ res, message: 'Profile updated', data: { user } });
});

// ─── PATCH /users/:id  (Admin only) ──────────────────────────

export const adminUpdateUser = asyncHandler(async (req, res) => {
  const input = req.body as AdminUpdateUserInput;
  const user = await userService.adminUpdateUser(req.params['id']!, input);
  sendSuccess({ res, message: 'User updated', data: { user } });
});

// ─── PATCH /users/:id/role  (Admin only) ─────────────────────

export const assignRole = asyncHandler(async (req, res) => {
  const input = req.body as AssignRoleInput;
  const user = await userService.assignRole(req.params['id']!, input, req.user!.id);
  sendCreated({ res, message: `Role updated to ${input.role}`, data: { user } });
});

// ─── PATCH /users/:id/status  (Admin only) ───────────────────

export const setUserStatus = asyncHandler(async (req, res) => {
  const input = req.body as SetStatusInput;
  const user = await userService.setUserStatus(req.params['id']!, input, req.user!.id);
  sendSuccess({ res, message: `User status set to ${input.status}`, data: { user } });
});

// ─── DELETE /users/:id  (Admin only) ─────────────────────────

export const deleteUser = asyncHandler(async (req, res) => {
  await userService.deleteUser(req.params['id']!, req.user!.id);
  sendNoContent(res);
});
