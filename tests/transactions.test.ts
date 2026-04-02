/**
 * PATH: tests/transactions.test.ts
 *
 * Tests cover:
 *  - CRUD operations with correct roles
 *  - Role enforcement (viewer can't create, analyst can't delete)
 *  - Filtering and pagination
 *  - Soft delete behaviour
 *  - Validation rejection
 */

import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app';

const app = createApp();
const prisma = new PrismaClient();

// ─── Helpers ──────────────────────────────────────────────────

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password });

  if (!res.body.data?.tokens?.accessToken) {
    throw new Error(`Login failed for ${email}: ${JSON.stringify(res.body)}`);
  }
  return res.body.data.tokens.accessToken;
}

const VALID_TRANSACTION = {
  amount: 1500.00,
  type: 'INCOME',
  category: 'Salary',
  date: '2024-01-15',
  description: 'January salary',
};

// ─── Suite ────────────────────────────────────────────────────

describe('Transaction Endpoints', () => {
  let adminToken: string;
  let analystToken: string;
  let viewerToken: string;
  let createdTransactionId: string;

  beforeAll(async () => {
    // Log in as the three seeded users
    [adminToken, analystToken, viewerToken] = await Promise.all([
      loginAs('admin@finance.dev', 'Admin@123'),
      loginAs('analyst@finance.dev', 'Analyst@123'),
      loginAs('viewer@finance.dev', 'Viewer@123'),
    ]);
  });

  afterAll(async () => {
    // Clean up any transactions created during tests
    await prisma.transaction.deleteMany({
      where: { description: { contains: 'TEST_' } },
    });
    await prisma.$disconnect();
  });

  // ── List ─────────────────────────────────────────────────────

  describe('GET /api/transactions', () => {
    it('viewer can list transactions', async () => {
      const res = await request(app)
        .get('/api/transactions')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data.transactions)).toBe(true);
      expect(res.body.meta).toMatchObject({
        page: 1,
        limit: 20,
      });
    });

    it('should filter by type', async () => {
      const res = await request(app)
        .get('/api/transactions?type=INCOME')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(200);
      res.body.data.transactions.forEach((tx: { type: string }) => {
        expect(tx.type).toBe('INCOME');
      });
    });

    it('should paginate correctly', async () => {
      const res = await request(app)
        .get('/api/transactions?page=1&limit=5')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.transactions.length).toBeLessThanOrEqual(5);
      expect(res.body.meta.limit).toBe(5);
    });

    it('should reject unauthenticated request', async () => {
      const res = await request(app).get('/api/transactions');
      expect(res.status).toBe(401);
    });

    it('should reject invalid query params', async () => {
      const res = await request(app)
        .get('/api/transactions?type=INVALID_TYPE')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(400);
    });
  });

  // ── Create ───────────────────────────────────────────────────

  describe('POST /api/transactions', () => {
    it('analyst can create a transaction', async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({ ...VALID_TRANSACTION, description: 'TEST_analyst_create' });

      expect(res.status).toBe(201);
      expect(res.body.data.transaction.amount).toBe(1500);
      expect(res.body.data.transaction.type).toBe('INCOME');
      expect(res.body.data.transaction.createdBy).toBeDefined();

      createdTransactionId = res.body.data.transaction.id;
    });

    it('admin can create a transaction', async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...VALID_TRANSACTION, description: 'TEST_admin_create' });

      expect(res.status).toBe(201);
    });

    it('viewer CANNOT create a transaction', async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Authorization', `Bearer ${viewerToken}`)
        .send(VALID_TRANSACTION);

      expect(res.status).toBe(403);
    });

    it('should reject negative amount', async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({ ...VALID_TRANSACTION, amount: -100 });

      expect(res.status).toBe(400);
      expect(res.body.errors[0].field).toBe('amount');
    });

    it('should reject future date', async () => {
      const futureDate = new Date();
      futureDate.setFullYear(futureDate.getFullYear() + 1);

      const res = await request(app)
        .post('/api/transactions')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({ ...VALID_TRANSACTION, date: futureDate.toISOString() });

      expect(res.status).toBe(400);
    });

    it('should reject missing required fields', async () => {
      const res = await request(app)
        .post('/api/transactions')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({ amount: 100 }); // missing type, category, date

      expect(res.status).toBe(400);
      expect(res.body.errors.length).toBeGreaterThanOrEqual(3);
    });
  });

  // ── Get by ID ────────────────────────────────────────────────

  describe('GET /api/transactions/:id', () => {
    it('should fetch a transaction by id', async () => {
      const res = await request(app)
        .get(`/api/transactions/${createdTransactionId}`)
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.transaction.id).toBe(createdTransactionId);
    });

    it('should return 404 for non-existent id', async () => {
      const res = await request(app)
        .get('/api/transactions/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(404);
    });
  });

  // ── Update ───────────────────────────────────────────────────

  describe('PATCH /api/transactions/:id', () => {
    it('analyst can update a transaction', async () => {
      const res = await request(app)
        .patch(`/api/transactions/${createdTransactionId}`)
        .set('Authorization', `Bearer ${analystToken}`)
        .send({ amount: 2000, category: 'Freelance' });

      expect(res.status).toBe(200);
      expect(res.body.data.transaction.amount).toBe(2000);
      expect(res.body.data.transaction.category).toBe('Freelance');
    });

    it('viewer CANNOT update a transaction', async () => {
      const res = await request(app)
        .patch(`/api/transactions/${createdTransactionId}`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({ amount: 999 });

      expect(res.status).toBe(403);
    });

    it('should reject empty update body', async () => {
      const res = await request(app)
        .patch(`/api/transactions/${createdTransactionId}`)
        .set('Authorization', `Bearer ${analystToken}`)
        .send({});

      expect(res.status).toBe(400);
    });
  });

  // ── Soft Delete ──────────────────────────────────────────────

  describe('DELETE /api/transactions/:id', () => {
    it('analyst CANNOT delete a transaction', async () => {
      const res = await request(app)
        .delete(`/api/transactions/${createdTransactionId}`)
        .set('Authorization', `Bearer ${analystToken}`);

      expect(res.status).toBe(403);
    });

    it('admin can soft-delete a transaction', async () => {
      const res = await request(app)
        .delete(`/api/transactions/${createdTransactionId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(204);
    });

    it('deleted transaction should not appear in list', async () => {
      const res = await request(app)
        .get(`/api/transactions/${createdTransactionId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      // Soft-deleted → 404 as if it doesn't exist
      expect(res.status).toBe(404);
    });

    it('deleted transaction should not be updatable', async () => {
      // Try to update the soft-deleted record
      const res = await request(app)
        .patch(`/api/transactions/${createdTransactionId}`)
        .set('Authorization', `Bearer ${analystToken}`)
        .send({ amount: 100 });

      expect(res.status).toBe(410); // Gone
    });
  });
});
