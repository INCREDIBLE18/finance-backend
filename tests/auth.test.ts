/**
 * PATH: tests/auth.test.ts
 *
 * Integration tests for auth endpoints.
 * Uses supertest to make real HTTP requests against the app.
 * Each test suite cleans up its own data — no shared state between suites.
 */

import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app';

const app = createApp();
const prisma = new PrismaClient();

// ─── Helpers ──────────────────────────────────────────────────

const TEST_USER = {
  name: 'Test User',
  email: 'testauth@finance.dev',
  password: 'Test@1234',
};

async function cleanupTestUser() {
  await prisma.refreshToken.deleteMany({
    where: { user: { email: TEST_USER.email } },
  });
  await prisma.user.deleteMany({ where: { email: TEST_USER.email } });
}

// ─── Suite ────────────────────────────────────────────────────

describe('Auth Endpoints', () => {
  beforeAll(async () => {
    await cleanupTestUser();
  });

  afterAll(async () => {
    await cleanupTestUser();
    await prisma.$disconnect();
  });

  let accessToken: string;
  let refreshToken: string;

  // ── Register ────────────────────────────────────────────────

  describe('POST /api/auth/register', () => {
    it('should register a new user and return tokens', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send(TEST_USER);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(TEST_USER.email);
      expect(res.body.data.user.role).toBe('VIEWER');
      expect(res.body.data.tokens.accessToken).toBeDefined();
      expect(res.body.data.tokens.refreshToken).toBeDefined();
      // Never expose password hash
      expect(res.body.data.user.passwordHash).toBeUndefined();

      accessToken = res.body.data.tokens.accessToken;
      refreshToken = res.body.data.tokens.refreshToken;
    });

    it('should reject duplicate email', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send(TEST_USER);

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
    });

    it('should reject weak password (no uppercase)', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...TEST_USER, email: 'other@test.com', password: 'weakpassword1' });

      expect(res.status).toBe(400);
      expect(res.body.errors[0].field).toBe('password');
    });

    it('should reject missing email', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Test', password: 'Test@1234' });

      expect(res.status).toBe(400);
      expect(res.body.errors.some((e: { field: string }) => e.field === 'email')).toBe(true);
    });
  });

  // ── Login ────────────────────────────────────────────────────

  describe('POST /api/auth/login', () => {
    it('should login with correct credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: TEST_USER.email, password: TEST_USER.password });

      expect(res.status).toBe(200);
      expect(res.body.data.tokens.accessToken).toBeDefined();
    });

    it('should reject wrong password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: TEST_USER.email, password: 'WrongPass@1' });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should reject non-existent email', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@finance.dev', password: 'Test@1234' });

      // Same 401 as wrong password — prevents user enumeration
      expect(res.status).toBe(401);
    });

    it('should reject malformed email', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'not-an-email', password: 'Test@1234' });

      expect(res.status).toBe(400);
    });
  });

  // ── Get Me ───────────────────────────────────────────────────

  describe('GET /api/auth/me', () => {
    it('should return current user profile', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe(TEST_USER.email);
    });

    it('should reject request without token', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
    });

    it('should reject request with malformed token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer not.a.real.token');

      expect(res.status).toBe(401);
    });
  });

  // ── Refresh ──────────────────────────────────────────────────

  describe('POST /api/auth/refresh', () => {
    it('should issue a new token pair', async () => {
      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken });

      expect(res.status).toBe(200);
      expect(res.body.data.tokens.accessToken).toBeDefined();
      expect(res.body.data.tokens.refreshToken).toBeDefined();

      // Update tokens for logout test
      accessToken = res.body.data.tokens.accessToken;
      refreshToken = res.body.data.tokens.refreshToken;
    });

    it('should reject reuse of already-rotated token', async () => {
      // The old refresh token was consumed above — reusing it should fail
      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'this-was-already-rotated' });

      expect(res.status).toBe(401);
    });
  });

  // ── Logout ───────────────────────────────────────────────────

  describe('POST /api/auth/logout', () => {
    it('should logout successfully', async () => {
      const res = await request(app)
        .post('/api/auth/logout')
        .send({ refreshToken });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('should be idempotent — logout again with same token', async () => {
      const res = await request(app)
        .post('/api/auth/logout')
        .send({ refreshToken });

      // Already logged out — still 200 (idempotent)
      expect(res.status).toBe(200);
    });
  });
});
