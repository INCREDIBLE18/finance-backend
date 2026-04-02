/**
 * PATH: src/modules/users/user.schema.ts
 */

import { z } from 'zod';
import { Role, UserStatus } from '@prisma/client';

// ─── Update profile (any user updating their own profile) ─────

export const updateProfileSchema = z.object({
  name: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(100)
    .trim()
    .optional(),

  // Password change requires current password for verification
  currentPassword: z.string().optional(),

  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72)
    .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Must contain at least one number')
    .optional(),
}).refine(
  (data) => {
    // If either password field is provided, both must be present
    const hasNew = !!data.newPassword;
    const hasCurrent = !!data.currentPassword;
    return hasNew === hasCurrent;
  },
  {
    message: 'Both currentPassword and newPassword are required to change password',
    path: ['currentPassword'],
  }
);

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

// ─── Admin: update any user ───────────────────────────────────

export const adminUpdateUserSchema = z.object({
  name: z.string().min(2).max(100).trim().optional(),
});

export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;

// ─── Admin: assign role ───────────────────────────────────────

export const assignRoleSchema = z.object({
  role: z.nativeEnum(Role, {
    errorMap: () => ({ message: `Role must be one of: ${Object.values(Role).join(', ')}` }),
  }),
});

export type AssignRoleInput = z.infer<typeof assignRoleSchema>;

// ─── Admin: set status ────────────────────────────────────────

export const setStatusSchema = z.object({
  status: z.nativeEnum(UserStatus, {
    errorMap: () => ({ message: `Status must be one of: ${Object.values(UserStatus).join(', ')}` }),
  }),
});

export type SetStatusInput = z.infer<typeof setStatusSchema>;

// ─── Query params for listing users ───────────────────────────

export const listUsersQuerySchema = z.object({
  role: z.nativeEnum(Role).optional(),
  status: z.nativeEnum(UserStatus).optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
