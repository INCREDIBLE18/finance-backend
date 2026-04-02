/**
 * Seed Script
 * Run with: npm run db:seed
 *
 * Creates:
 *  - 1 Admin   → admin@finance.dev      / Admin@123
 *  - 1 Analyst → analyst@finance.dev    / Analyst@123
 *  - 1 Viewer  → viewer@finance.dev     / Viewer@123
 *  - 30 sample transactions across 6 months
 */

import { PrismaClient, Role, TransactionType } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// ─── Helpers ──────────────────────────────────────────────────

function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

// ─── Seed Data ────────────────────────────────────────────────

const CATEGORIES = {
  INCOME: ['Salary', 'Freelance', 'Investment', 'Bonus', 'Rental Income'],
  EXPENSE: ['Rent', 'Food', 'Utilities', 'Transport', 'Healthcare', 'Entertainment', 'Shopping'],
};

async function main() {
  console.log('🌱 Starting seed...');

  // Clean existing data (order matters — FK constraints)
  await prisma.refreshToken.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.user.deleteMany();

  // ── Users ────────────────────────────────────────────────────
  const SALT_ROUNDS = 10;

  const [admin, analyst, viewer] = await Promise.all([
    prisma.user.create({
      data: {
        email: 'admin@finance.dev',
        name: 'Alice Admin',
        passwordHash: await bcrypt.hash('Admin@123', SALT_ROUNDS),
        role: Role.ADMIN,
      },
    }),
    prisma.user.create({
      data: {
        email: 'analyst@finance.dev',
        name: 'Bob Analyst',
        passwordHash: await bcrypt.hash('Analyst@123', SALT_ROUNDS),
        role: Role.ANALYST,
      },
    }),
    prisma.user.create({
      data: {
        email: 'viewer@finance.dev',
        name: 'Carol Viewer',
        passwordHash: await bcrypt.hash('Viewer@123', SALT_ROUNDS),
        role: Role.VIEWER,
      },
    }),
  ]);

  console.log(`✅ Created users: ${admin.email}, ${analyst.email}, ${viewer.email}`);

  // ── Transactions ─────────────────────────────────────────────
  // Spread across ~180 days, created by admin or analyst
  const creators = [admin.id, analyst.id];

  const transactionData = Array.from({ length: 40 }, (_, i) => {
    const isIncome = i % 4 === 0; // ~25% income, ~75% expense (realistic)
    const type = isIncome ? TransactionType.INCOME : TransactionType.EXPENSE;
    const categories = isIncome ? CATEGORIES.INCOME : CATEGORIES.EXPENSE;
    const category = categories[randomBetween(0, categories.length - 1)];
    const amount = isIncome
      ? randomBetween(3000, 15000)       // Income: 3k–15k
      : randomBetween(100, 4000);        // Expense: 100–4k

    return {
      amount: amount,
      type,
      category,
      description: `${category} — ${isIncome ? 'received' : 'paid'} in month ${Math.floor(i / 7) + 1}`,
      date: daysAgo(randomBetween(0, 180)),
      createdById: creators[i % 2],
    };
  });

  await prisma.transaction.createMany({ data: transactionData });
  console.log(`✅ Created ${transactionData.length} transactions`);

  console.log('\n📋 Seed credentials:');
  console.log('   Admin   → admin@finance.dev   / Admin@123');
  console.log('   Analyst → analyst@finance.dev / Analyst@123');
  console.log('   Viewer  → viewer@finance.dev  / Viewer@123');
  console.log('\n🎉 Seed complete!');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
