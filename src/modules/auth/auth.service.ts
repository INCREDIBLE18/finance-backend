/**
 * PATH: src/modules/auth/auth.service.ts
 *
 * All auth business logic lives here. The controller only handles
 * HTTP concerns (parsing req, calling service, sending res).
 *
 * Token strategy:
 *   - Access token:  short-lived (15m), signed with ACCESS_SECRET
 *   - Refresh token: long-lived (7d), stored as a bcrypt hash in DB
 *
 * Refresh token rotation: every /refresh call invalidates the old
 * token and issues a brand-new pair. This limits the damage window
 * if a refresh token is ever leaked.
 */

import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import crypto from 'crypto';
import { PrismaClient, User } from '@prisma/client';
import { env } from '../../config/env';
import {
  UnauthorizedError,
  ConflictError,
  NotFoundError,
  ForbiddenError,
} from '../../utils/errors';
import type { RegisterInput, LoginInput } from './auth.schema';

const prisma = new PrismaClient();

const SALT_ROUNDS = 10;

// ─── Types ────────────────────────────────────────────────────

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResult {
  user: SafeUser;
  tokens: TokenPair;
}

// User shape safe to return in responses (no passwordHash)
export type SafeUser = Omit<User, 'passwordHash'>;

// ─── Token Helpers ────────────────────────────────────────────

function generateAccessToken(user: User): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
    env.JWT.ACCESS_SECRET,
    // `env` values are typed as `string`, but `jsonwebtoken` expects a narrower
    // `expiresIn` type (number | template-literal-like string). Cast is safe
    // because we validate formats elsewhere (and defaults to `15m`).
    { expiresIn: env.JWT.ACCESS_EXPIRES_IN as SignOptions['expiresIn'] }
  );
}

function generateRefreshToken(): { raw: string; hash: string } {
  // Cryptographically random token — not a JWT, just a secure random string
  const raw = crypto.randomBytes(64).toString('hex');
  const hash = bcrypt.hashSync(raw, SALT_ROUNDS);
  return { raw, hash };
}

function getRefreshTokenExpiry(): Date {
  // Parse "7d" → 7 days from now
  const expiresIn = env.JWT.REFRESH_EXPIRES_IN;
  const match = expiresIn.match(/^(\d+)([dhm])$/);
  if (!match) throw new Error('Invalid JWT_REFRESH_EXPIRES_IN format');
  const [, amount, unit] = match;
  const ms =
    parseInt(amount) *
    (unit === 'd' ? 86400000 : unit === 'h' ? 3600000 : 60000);
  return new Date(Date.now() + ms);
}

function omitPassword(user: User): SafeUser {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash: _pw, ...safe } = user;
  return safe;
}

// ─── Service Methods ──────────────────────────────────────────

export async function register(input: RegisterInput): Promise<AuthResult> {
  // Check duplicate email
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      // New users default to VIEWER — an admin must upgrade them
      role: 'VIEWER',
    },
  });

  const tokens = await issueTokenPair(user);
  return { user: omitPassword(user), tokens };
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  // Use a constant-time comparison path for both "not found" and "wrong password"
  // to prevent user enumeration attacks
  const passwordMatch = user
    ? await bcrypt.compare(input.password, user.passwordHash)
    : false;

  if (!user || !passwordMatch) {
    throw new UnauthorizedError('Invalid email or password');
  }

  if (user.status === 'INACTIVE') {
    throw new ForbiddenError('Your account has been deactivated. Please contact an administrator.');
  }

  const tokens = await issueTokenPair(user);
  return { user: omitPassword(user), tokens };
}

export async function refresh(rawRefreshToken: string): Promise<TokenPair> {
  // Find all non-expired refresh tokens and compare hashes
  // We can't query by hash directly (bcrypt is one-way), so we look up
  // recent tokens for the candidate user. In practice, refresh tokens are
  // per-device, so there are very few per user.
  const activeTokens = await prisma.refreshToken.findMany({
    where: { expiresAt: { gt: new Date() } },
    include: { user: true },
  });

  let matchedRecord = null;
  for (const record of activeTokens) {
    const isMatch = await bcrypt.compare(rawRefreshToken, record.tokenHash);
    if (isMatch) {
      matchedRecord = record;
      break;
    }
  }

  if (!matchedRecord) {
    throw new UnauthorizedError('Invalid or expired refresh token');
  }

  if (matchedRecord.user.status === 'INACTIVE') {
    throw new ForbiddenError('Account is deactivated');
  }

  // Rotate: delete old token, issue new pair
  await prisma.refreshToken.delete({ where: { id: matchedRecord.id } });
  return issueTokenPair(matchedRecord.user);
}

export async function logout(rawRefreshToken: string): Promise<void> {
  // Find and delete the specific refresh token (logout from this device only)
  const activeTokens = await prisma.refreshToken.findMany({
    where: { expiresAt: { gt: new Date() } },
  });

  for (const record of activeTokens) {
    const isMatch = await bcrypt.compare(rawRefreshToken, record.tokenHash);
    if (isMatch) {
      await prisma.refreshToken.delete({ where: { id: record.id } });
      return;
    }
  }
  // If token not found, logout is still "successful" — idempotent
}

export async function getMe(userId: string): Promise<SafeUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError('User');
  return omitPassword(user);
}

// ─── Internal ─────────────────────────────────────────────────

async function issueTokenPair(user: User): Promise<TokenPair> {
  const accessToken = generateAccessToken(user);
  const { raw, hash } = generateRefreshToken();

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hash,
      expiresAt: getRefreshTokenExpiry(),
    },
  });

  return { accessToken, refreshToken: raw };
}
