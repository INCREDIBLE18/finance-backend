/**
 * PATH: src/modules/auth/auth.schema.ts
 *
 * Zod schemas for all auth request bodies.
 * These are the single source of truth for what each endpoint accepts.
 * The validate() middleware uses these before the controller is ever called.
 */

import { z } from 'zod';

// ─── Register ─────────────────────────────────────────────────

export const registerSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name must be at most 100 characters')
    .trim(),

  email: z
    .string({ required_error: 'Email is required' })
    .email('Invalid email address')
    .toLowerCase()
    .trim(),

  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters') // bcrypt max
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

export type RegisterInput = z.infer<typeof registerSchema>;

// ─── Login ────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .email('Invalid email address')
    .toLowerCase()
    .trim(),

  password: z.string({ required_error: 'Password is required' }),
});

export type LoginInput = z.infer<typeof loginSchema>;

// ─── Refresh Token ────────────────────────────────────────────

export const refreshSchema = z.object({
  refreshToken: z.string({ required_error: 'Refresh token is required' }),
});

export type RefreshInput = z.infer<typeof refreshSchema>;
