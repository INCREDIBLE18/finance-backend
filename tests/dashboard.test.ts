/**
 * PATH: tests/dashboard.test.ts
 *
 * Tests cover:
 *  - Summary shape and value types
 *  - Category totals structure
 *  - Trend access control (viewer blocked from trends)
 *  - Recent transactions limit param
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
  return res.body.data.tokens.accessToken;
}

// ─── Suite ────────────────────────────────────────────────────

describe('Dashboard Endpoints', () => {
  let adminToken: string;
  let analystToken: string;
  let viewerToken: string;

  beforeAll(async () => {
    [adminToken, analystToken, viewerToken] = await Promise.all([
      loginAs('admin@finance.dev', 'Admin@123'),
      loginAs('analyst@finance.dev', 'Analyst@123'),
      loginAs('viewer@finance.dev', 'Viewer@123'),
    ]);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  // ── Summary ──────────────────────────────────────────────────

  describe('GET /api/dashboard/summary', () => {
    it('viewer can access summary', async () => {
      const res = await request(app)
        .get('/api/dashboard/summary')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('summary contains all required fields', async () => {
      const res = await request(app)
        .get('/api/dashboard/summary')
        .set('Authorization', `Bearer ${adminToken}`);

      const { data } = res.body;
      expect(typeof data.totalIncome).toBe('number');
      expect(typeof data.totalExpenses).toBe('number');
      expect(typeof data.netBalance).toBe('number');
      expect(typeof data.transactionCount).toBe('number');
      expect(typeof data.incomeCount).toBe('number');
      expect(typeof data.expenseCount).toBe('number');
    });

    it('net balance equals income minus expenses', async () => {
      const res = await request(app)
        .get('/api/dashboard/summary')
        .set('Authorization', `Bearer ${adminToken}`);

      const { totalIncome, totalExpenses, netBalance } = res.body.data;
      // Allow tiny float rounding — within 0.01
      expect(Math.abs(netBalance - (totalIncome - totalExpenses))).toBeLessThan(0.01);
    });

    it('should reject unauthenticated request', async () => {
      const res = await request(app).get('/api/dashboard/summary');
      expect(res.status).toBe(401);
    });
  });

  // ── Category Totals ──────────────────────────────────────────

  describe('GET /api/dashboard/by-category', () => {
    it('returns category totals array', async () => {
      const res = await request(app)
        .get('/api/dashboard/by-category')
        .set('Authorization', `Bearer ${analystToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data.categories)).toBe(true);
    });

    it('each category entry has correct shape', async () => {
      const res = await request(app)
        .get('/api/dashboard/by-category')
        .set('Authorization', `Bearer ${adminToken}`);

      res.body.data.categories.forEach((cat: unknown) => {
        const c = cat as { category: string; type: string; total: number; count: number };
        expect(typeof c.category).toBe('string');
        expect(['INCOME', 'EXPENSE']).toContain(c.type);
        expect(typeof c.total).toBe('number');
        expect(typeof c.count).toBe('number');
        expect(c.total).toBeGreaterThanOrEqual(0);
      });
    });
  });

  // ── Recent Transactions ───────────────────────────────────────

  describe('GET /api/dashboard/recent', () => {
    it('returns recent transactions', async () => {
      const res = await request(app)
        .get('/api/dashboard/recent')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data.transactions)).toBe(true);
    });

    it('respects limit param', async () => {
      const res = await request(app)
        .get('/api/dashboard/recent?limit=3')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.transactions.length).toBeLessThanOrEqual(3);
    });

    it('caps limit at 50', async () => {
      const res = await request(app)
        .get('/api/dashboard/recent?limit=999')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.transactions.length).toBeLessThanOrEqual(50);
    });
  });

  // ── Monthly Trends ────────────────────────────────────────────

  describe('GET /api/dashboard/trends/monthly', () => {
    it('analyst can access monthly trends', async () => {
      const res = await request(app)
        .get('/api/dashboard/trends/monthly')
        .set('Authorization', `Bearer ${analystToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data.trends)).toBe(true);
    });

    it('viewer CANNOT access monthly trends', async () => {
      const res = await request(app)
        .get('/api/dashboard/trends/monthly')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(403);
    });

    it('each trend entry has correct shape', async () => {
      const res = await request(app)
        .get('/api/dashboard/trends/monthly?months=3')
        .set('Authorization', `Bearer ${adminToken}`);

      res.body.data.trends.forEach((trend: unknown) => {
        const t = trend as {
          year: number; month: number; monthLabel: string;
          income: number; expenses: number; net: number;
        };
        expect(typeof t.year).toBe('number');
        expect(typeof t.month).toBe('number');
        expect(t.month).toBeGreaterThanOrEqual(1);
        expect(t.month).toBeLessThanOrEqual(12);
        expect(typeof t.monthLabel).toBe('string');
        expect(typeof t.income).toBe('number');
        expect(typeof t.expenses).toBe('number');
        expect(typeof t.net).toBe('number');
      });
    });
  });

  // ── Weekly Trends ─────────────────────────────────────────────

  describe('GET /api/dashboard/trends/weekly', () => {
    it('analyst can access weekly trends', async () => {
      const res = await request(app)
        .get('/api/dashboard/trends/weekly')
        .set('Authorization', `Bearer ${analystToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data.trends)).toBe(true);
    });

    it('viewer CANNOT access weekly trends', async () => {
      const res = await request(app)
        .get('/api/dashboard/trends/weekly')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(403);
    });

    it('each weekly trend has weekStart as ISO date string', async () => {
      const res = await request(app)
        .get('/api/dashboard/trends/weekly?weeks=4')
        .set('Authorization', `Bearer ${adminToken}`);

      res.body.data.trends.forEach((trend: unknown) => {
        const t = trend as { weekStart: string; income: number; expenses: number; net: number };
        // weekStart should be a valid date string like "2024-01-08"
        expect(t.weekStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(typeof t.income).toBe('number');
        expect(typeof t.expenses).toBe('number');
      });
    });
  });
});
