/**
 * PATH: src/modules/transactions/transaction.schema.ts
 */

import { z } from 'zod';
import { TransactionType } from '@prisma/client';

// ─── Shared field definitions ─────────────────────────────────

const amountField = z
  .number({ required_error: 'Amount is required', invalid_type_error: 'Amount must be a number' })
  .positive('Amount must be greater than zero')
  .multipleOf(0.01, 'Amount can have at most 2 decimal places')
  .max(999_999_999.99, 'Amount exceeds maximum allowed value');

const typeField = z.nativeEnum(TransactionType, {
  errorMap: () => ({
    message: `Type must be one of: ${Object.values(TransactionType).join(', ')}`,
  }),
});

const categoryField = z
  .string({ required_error: 'Category is required' })
  .min(1, 'Category cannot be empty')
  .max(100, 'Category must be at most 100 characters')
  .trim();

const dateField = z.coerce
  .date({ invalid_type_error: 'Date must be a valid ISO date string' })
  .refine((d) => d <= new Date(), 'Transaction date cannot be in the future');

// ─── Create transaction ───────────────────────────────────────

export const createTransactionSchema = z.object({
  amount: amountField,
  type: typeField,
  category: categoryField,
  date: dateField,
  description: z.string().max(500, 'Description must be at most 500 characters').trim().optional(),
});

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

// ─── Update transaction (all fields optional) ─────────────────

export const updateTransactionSchema = z
  .object({
    amount: amountField.optional(),
    type: typeField.optional(),
    category: categoryField.optional(),
    date: dateField.optional(),
    description: z.string().max(500).trim().optional().nullable(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;

// ─── List / filter query params ───────────────────────────────

export const listTransactionsQuerySchema = z
  .object({
    // Filters
    type: typeField.optional(),
    category: z.string().trim().optional(),
    search: z.string().trim().optional(),         // searches description
    dateFrom: z.coerce.date().optional(),
    dateTo: z.coerce.date().optional(),
    minAmount: z.coerce.number().positive().optional(),
    maxAmount: z.coerce.number().positive().optional(),
    createdById: z.string().uuid().optional(),    // Admin: filter by creator

    // Pagination
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),

    // Sorting
    sortBy: z
      .enum(['date', 'amount', 'category', 'createdAt'])
      .default('date'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .refine(
    (data) => {
      if (data.dateFrom && data.dateTo) return data.dateFrom <= data.dateTo;
      return true;
    },
    { message: 'dateFrom must be before or equal to dateTo', path: ['dateFrom'] }
  )
  .refine(
    (data) => {
      if (data.minAmount && data.maxAmount) return data.minAmount <= data.maxAmount;
      return true;
    },
    { message: 'minAmount must be less than or equal to maxAmount', path: ['minAmount'] }
  );

export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
