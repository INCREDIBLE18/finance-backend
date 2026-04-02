/**
 * PATH: src/modules/users/user.service.ts
 *
 * Business rules enforced here:
 *  - A user cannot change their own role
 *  - A user cannot deactivate themselves
 *  - An admin cannot demote themselves (prevents lockout)
 *  - Password change requires current password verification
 *  - Listing excludes the requester's own record (for admin user management UIs)
 */

import bcrypt from 'bcryptjs';
import { PrismaClient, Role, User, UserStatus, Prisma } from '@prisma/client';
import {
  NotFoundError,
  ForbiddenError,
  UnauthorizedError,
  ConflictError,
} from '../../utils/errors';
import { buildPaginationMeta } from '../../utils/pagination';
import type {
  UpdateProfileInput,
  AdminUpdateUserInput,
  AssignRoleInput,
  SetStatusInput,
  ListUsersQuery,
} from './user.schema';

const prisma = new PrismaClient();
const SALT_ROUNDS = 10;

// Fields safe to return in every user response
const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

// ─── List users (Admin only) ──────────────────────────────────

export async function listUsers(query: ListUsersQuery, requesterId: string) {
  const { role, status, search, page, limit } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.UserWhereInput = {
    // Never show the requester in their own user management list
    id: { not: requesterId },
    ...(role && { role }),
    ...(status && { status }),
    ...(search && {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ],
    }),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: SAFE_USER_SELECT,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users,
    meta: buildPaginationMeta(total, { page, limit }),
  };
}

// ─── Get single user ──────────────────────────────────────────

export async function getUserById(userId: string): Promise<Omit<User, 'passwordHash'>> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: SAFE_USER_SELECT,
  });

  if (!user) throw new NotFoundError('User');
  return user as Omit<User, 'passwordHash'>;
}

// ─── Update own profile ───────────────────────────────────────

export async function updateProfile(userId: string, input: UpdateProfileInput) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError('User');

  const updateData: Prisma.UserUpdateInput = {};

  if (input.name) {
    updateData.name = input.name;
  }

  // Password change flow
  if (input.newPassword && input.currentPassword) {
    const isCurrentValid = await bcrypt.compare(input.currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      throw new UnauthorizedError('Current password is incorrect');
    }
    updateData.passwordHash = await bcrypt.hash(input.newPassword, SALT_ROUNDS);
  }

  if (Object.keys(updateData).length === 0) {
    throw new ConflictError('No changes provided');
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: updateData,
    select: SAFE_USER_SELECT,
  });

  return updated;
}

// ─── Admin: update any user's basic info ──────────────────────

export async function adminUpdateUser(userId: string, input: AdminUpdateUserInput) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError('User');

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { name: input.name },
    select: SAFE_USER_SELECT,
  });

  return updated;
}

// ─── Admin: assign role ───────────────────────────────────────

export async function assignRole(
  targetUserId: string,
  input: AssignRoleInput,
  requesterId: string
) {
  // Prevent admin from changing their own role — accidental lockout protection
  if (targetUserId === requesterId) {
    throw new ForbiddenError('You cannot change your own role');
  }

  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) throw new NotFoundError('User');

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { role: input.role },
    select: SAFE_USER_SELECT,
  });

  return updated;
}

// ─── Admin: activate / deactivate user ───────────────────────

export async function setUserStatus(
  targetUserId: string,
  input: SetStatusInput,
  requesterId: string
) {
  // Prevent self-deactivation
  if (targetUserId === requesterId) {
    throw new ForbiddenError('You cannot change your own status');
  }

  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) throw new NotFoundError('User');

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { status: input.status },
    select: SAFE_USER_SELECT,
  });

  // If deactivating, revoke all their refresh tokens immediately
  if (input.status === UserStatus.INACTIVE) {
    await prisma.refreshToken.deleteMany({ where: { userId: targetUserId } });
  }

  return updated;
}

// ─── Admin: delete user ───────────────────────────────────────

export async function deleteUser(targetUserId: string, requesterId: string) {
  if (targetUserId === requesterId) {
    throw new ForbiddenError('You cannot delete your own account');
  }

  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) throw new NotFoundError('User');

  // Prevent deleting the last admin
  if (user.role === Role.ADMIN) {
    const adminCount = await prisma.user.count({ where: { role: Role.ADMIN } });
    if (adminCount <= 1) {
      throw new ForbiddenError('Cannot delete the last admin account');
    }
  }

  await prisma.user.delete({ where: { id: targetUserId } });
}
