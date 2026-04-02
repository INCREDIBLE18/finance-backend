/**
 * PATH: src/modules/dashboard/dashboard.service.ts
 *
 * All aggregation queries live here.
 * Every query filters deletedAt: null — soft-deleted records
 * are excluded from all financial summaries automatically.
 *
 * Prisma's aggregate() and groupBy() keep everything type-safe
 * without dropping into raw SQL.
 */

import { PrismaClient, TransactionType } from '@prisma/client';

const prisma = new PrismaClient();

// ─── Types ────────────────────────────────────────────────────

export interface SummaryResult {
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  transactionCount: number;
  incomeCount: number;
  expenseCount: number;
}

export interface CategoryTotal {
  category: string;
  type: TransactionType;
  total: number;
  count: number;
}

export interface MonthlyTrend {
  year: number;
  month: number;       // 1–12
  monthLabel: string;  // "Jan 2024"
  income: number;
  expenses: number;
  net: number;
}

export interface WeeklyTrend {
  weekStart: string;   // ISO date string of Monday
  income: number;
  expenses: number;
  net: number;
}

export interface RecentTransaction {
  id: string;
  amount: number;
  type: TransactionType;
  category: string;
  description: string | null;
  date: Date;
  createdBy: { id: string; name: string };
}

// ─── Summary ──────────────────────────────────────────────────

export async function getSummary(): Promise<SummaryResult> {
  const [incomeAgg, expenseAgg, incomeCount, expenseCount] = await Promise.all([
    prisma.transaction.aggregate({
      where: { type: TransactionType.INCOME, deletedAt: null },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.transaction.aggregate({
      where: { type: TransactionType.EXPENSE, deletedAt: null },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.transaction.count({
      where: { type: TransactionType.INCOME, deletedAt: null },
    }),
    prisma.transaction.count({
      where: { type: TransactionType.EXPENSE, deletedAt: null },
    }),
  ]);

  const totalIncome = Number(incomeAgg._sum.amount ?? 0);
  const totalExpenses = Number(expenseAgg._sum.amount ?? 0);

  return {
    totalIncome,
    totalExpenses,
    netBalance: totalIncome - totalExpenses,
    transactionCount: incomeCount + expenseCount,
    incomeCount,
    expenseCount,
  };
}

// ─── Category breakdown ───────────────────────────────────────

export async function getCategoryTotals(): Promise<CategoryTotal[]> {
  const results = await prisma.transaction.groupBy({
    by: ['category', 'type'],
    where: { deletedAt: null },
    _sum: { amount: true },
    _count: { id: true },
    orderBy: { _sum: { amount: 'desc' } },
  });

  return results.map((r) => ({
    category: r.category,
    type: r.type,
    total: Number(r._sum.amount ?? 0),
    count: r._count.id,
  }));
}

// ─── Monthly trends ───────────────────────────────────────────

export async function getMonthlyTrends(monthsBack = 6): Promise<MonthlyTrend[]> {
  // Use raw query for date truncation — Prisma groupBy doesn't support
  // date functions directly, but $queryRaw keeps it type-safe enough
  const since = new Date();
  since.setMonth(since.getMonth() - monthsBack);
  since.setDate(1);
  since.setHours(0, 0, 0, 0);

  type RawRow = {
    year: bigint;
    month: bigint;
    type: TransactionType;
    total: string;
    count: bigint;
  };

  const rows = await prisma.$queryRaw<RawRow[]>`
    SELECT
      EXTRACT(YEAR  FROM date)::int AS year,
      EXTRACT(MONTH FROM date)::int AS month,
      type,
      SUM(amount)::text             AS total,
      COUNT(*)::int                 AS count
    FROM transactions
    WHERE
      deleted_at IS NULL
      AND date >= ${since}
    GROUP BY year, month, type
    ORDER BY year ASC, month ASC
  `;

  // Build a map of year-month → { income, expenses }
  const map = new Map<string, { year: number; month: number; income: number; expenses: number }>();

  for (const row of rows) {
    const year = Number(row.year);
    const month = Number(row.month);
    const key = `${year}-${month}`;
    const total = parseFloat(row.total);

    if (!map.has(key)) {
      map.set(key, { year, month, income: 0, expenses: 0 });
    }

    const entry = map.get(key)!;
    if (row.type === TransactionType.INCOME) {
      entry.income += total;
    } else {
      entry.expenses += total;
    }
  }

  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                       'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return Array.from(map.values()).map(({ year, month, income, expenses }) => ({
    year,
    month,
    monthLabel: `${MONTH_NAMES[month - 1]} ${year}`,
    income: parseFloat(income.toFixed(2)),
    expenses: parseFloat(expenses.toFixed(2)),
    net: parseFloat((income - expenses).toFixed(2)),
  }));
}

// ─── Weekly trends ────────────────────────────────────────────

export async function getWeeklyTrends(weeksBack = 8): Promise<WeeklyTrend[]> {
  const since = new Date();
  since.setDate(since.getDate() - weeksBack * 7);
  since.setHours(0, 0, 0, 0);

  type RawRow = {
    week_start: Date;
    type: TransactionType;
    total: string;
  };

  const rows = await prisma.$queryRaw<RawRow[]>`
    SELECT
      DATE_TRUNC('week', date)::date AS week_start,
      type,
      SUM(amount)::text              AS total
    FROM transactions
    WHERE
      deleted_at IS NULL
      AND date >= ${since}
    GROUP BY week_start, type
    ORDER BY week_start ASC
  `;

  const map = new Map<string, { weekStart: string; income: number; expenses: number }>();

  for (const row of rows) {
    const weekStart = new Date(row.week_start).toISOString().split('T')[0]!;
    const total = parseFloat(row.total);

    if (!map.has(weekStart)) {
      map.set(weekStart, { weekStart, income: 0, expenses: 0 });
    }

    const entry = map.get(weekStart)!;
    if (row.type === TransactionType.INCOME) {
      entry.income += total;
    } else {
      entry.expenses += total;
    }
  }

  return Array.from(map.values()).map(({ weekStart, income, expenses }) => ({
    weekStart,
    income: parseFloat(income.toFixed(2)),
    expenses: parseFloat(expenses.toFixed(2)),
    net: parseFloat((income - expenses).toFixed(2)),
  }));
}

// ─── Recent transactions ──────────────────────────────────────

export async function getRecentTransactions(limit = 10): Promise<RecentTransaction[]> {
  const transactions = await prisma.transaction.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      amount: true,
      type: true,
      category: true,
      description: true,
      date: true,
      createdBy: { select: { id: true, name: true } },
    },
    orderBy: { date: 'desc' },
    take: limit,
  });

  return transactions.map((tx) => ({
    ...tx,
    amount: Number(tx.amount),
  }));
}
