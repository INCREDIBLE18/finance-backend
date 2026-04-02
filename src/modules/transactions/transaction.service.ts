/**
 * PATH: src/modules/transactions/transaction.service.ts
 *
 * Business rules enforced here:
 *  - Soft delete: deletedAt is set, record stays in DB forever
 *  - All queries silently exclude soft-deleted records (deletedAt: null)
 *  - Viewers can list/view but the route layer prevents create/update/delete
 *  - Analysts can create and update but not delete (role middleware handles this)
 *  - Admins can do everything including soft delete
 *  - Fetching a soft-deleted record by ID returns 404 (as if it doesn't exist)
 *  - Updating a soft-deleted record is rejected with 410 Gone
 */

import { PrismaClient, Prisma, TransactionType } from '@prisma/client';
import { NotFoundError, GoneError } from '../../utils/errors';
import { buildPaginationMeta } from '../../utils/pagination';
import type {
  CreateTransactionInput,
  UpdateTransactionInput,
  ListTransactionsQuery,
} from './transaction.schema';

const prisma = new PrismaClient();

// Fields included in every transaction response
const TRANSACTION_SELECT = {
  id: true,
  amount: true,
  type: true,
  category: true,
  description: true,
  date: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  createdBy: {
    select: { id: true, name: true, email: true },
  },
} as const;

// ─── List transactions ────────────────────────────────────────

export async function listTransactions(query: ListTransactionsQuery) {
  const {
    type, category, search, dateFrom, dateTo,
    minAmount, maxAmount, createdById,
    page, limit, sortBy, sortOrder,
  } = query;

  const skip = (page - 1) * limit;

  const where: Prisma.TransactionWhereInput = {
    // Always exclude soft-deleted records
    deletedAt: null,

    // Optional filters — only applied when provided
    ...(type && { type }),

    ...(category && {
      category: { contains: category, mode: 'insensitive' as const },
    }),

    ...(search && {
      description: { contains: search, mode: 'insensitive' as const },
    }),

    ...(createdById && { createdById }),

    // Date range
    ...((dateFrom || dateTo) && {
      date: {
        ...(dateFrom && { gte: dateFrom }),
        ...(dateTo && { lte: dateTo }),
      },
    }),

    // Amount range (Prisma Decimal comparisons)
    ...((minAmount || maxAmount) && {
      amount: {
        ...(minAmount && { gte: minAmount }),
        ...(maxAmount && { lte: maxAmount }),
      },
    }),
  };

  const orderBy: Prisma.TransactionOrderByWithRelationInput =
    sortBy === 'amount'
      ? { amount: sortOrder }
      : sortBy === 'category'
      ? { category: sortOrder }
      : sortBy === 'createdAt'
      ? { createdAt: sortOrder }
      : { date: sortOrder }; // default: date

  const [transactions, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      select: TRANSACTION_SELECT,
      orderBy,
      skip,
      take: limit,
    }),
    prisma.transaction.count({ where }),
  ]);

  // Serialize Decimal → number for JSON response
  const serialized = transactions.map(serializeTransaction);

  return {
    transactions: serialized,
    meta: buildPaginationMeta(total, { page, limit }),
  };
}

// ─── Get single transaction ───────────────────────────────────

export async function getTransactionById(id: string) {
  const transaction = await prisma.transaction.findFirst({
    where: { id, deletedAt: null },
    select: TRANSACTION_SELECT,
  });

  if (!transaction) throw new NotFoundError('Transaction');

  return serializeTransaction(transaction);
}

// ─── Create transaction ───────────────────────────────────────

export async function createTransaction(
  input: CreateTransactionInput,
  createdById: string
) {
  const transaction = await prisma.transaction.create({
    data: {
      amount: input.amount,
      type: input.type,
      category: input.category,
      description: input.description,
      date: input.date,
      createdById,
    },
    select: TRANSACTION_SELECT,
  });

  return serializeTransaction(transaction);
}

// ─── Update transaction ───────────────────────────────────────

export async function updateTransaction(id: string, input: UpdateTransactionInput) {
  // Check existence first, including soft-deleted state
  const existing = await prisma.transaction.findUnique({ where: { id } });

  if (!existing) throw new NotFoundError('Transaction');

  // Soft-deleted records cannot be updated — return 410 Gone
  if (existing.deletedAt !== null) {
    throw new GoneError('Transaction has been deleted and cannot be updated');
  }

  const transaction = await prisma.transaction.update({
    where: { id },
    data: {
      ...(input.amount !== undefined && { amount: input.amount }),
      ...(input.type !== undefined && { type: input.type }),
      ...(input.category !== undefined && { category: input.category }),
      ...(input.date !== undefined && { date: input.date }),
      // Allow explicitly setting description to null (clearing it)
      ...('description' in input && { description: input.description }),
    },
    select: TRANSACTION_SELECT,
  });

  return serializeTransaction(transaction);
}

// ─── Soft delete transaction ──────────────────────────────────

export async function softDeleteTransaction(id: string) {
  const existing = await prisma.transaction.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) throw new NotFoundError('Transaction');

  await prisma.transaction.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}

// ─── Summary helpers (used by dashboard service) ──────────────

export async function getTotals(type: TransactionType): Promise<number> {
  const result = await prisma.transaction.aggregate({
    where: { type, deletedAt: null },
    _sum: { amount: true },
  });
  return Number(result._sum.amount ?? 0);
}

// ─── Serialization ────────────────────────────────────────────
// Prisma returns Decimal objects — convert to JS number for JSON

type RawTransaction = Awaited<
  ReturnType<typeof prisma.transaction.findFirst<{ select: typeof TRANSACTION_SELECT }>>
>;

function serializeTransaction(tx: NonNullable<RawTransaction>) {
  return {
    ...tx,
    amount: Number(tx.amount),
  };
}
