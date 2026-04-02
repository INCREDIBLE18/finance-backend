/**
 * PATH: src/modules/transactions/transaction.controller.ts
 */

import { Request, Response, NextFunction } from 'express';
import * as transactionService from './transaction.service';
import { sendSuccess, sendCreated, sendNoContent } from '../../utils/response';
import type {
  CreateTransactionInput,
  UpdateTransactionInput,
  ListTransactionsQuery,
} from './transaction.schema';

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };

// ─── GET /transactions ────────────────────────────────────────

export const listTransactions = asyncHandler(async (req, res) => {
  const query = req.query as unknown as ListTransactionsQuery;
  const result = await transactionService.listTransactions(query);

  sendSuccess({
    res,
    message: 'Transactions fetched',
    data: { transactions: result.transactions },
    meta: result.meta,
  });
});

// ─── GET /transactions/:id ────────────────────────────────────

export const getTransactionById = asyncHandler(async (req, res) => {
  const transaction = await transactionService.getTransactionById(req.params['id']!);
  sendSuccess({ res, message: 'Transaction fetched', data: { transaction } });
});

// ─── POST /transactions ───────────────────────────────────────

export const createTransaction = asyncHandler(async (req, res) => {
  const input = req.body as CreateTransactionInput;
  const transaction = await transactionService.createTransaction(input, req.user!.id);

  sendCreated({
    res,
    message: 'Transaction created',
    data: { transaction },
  });
});

// ─── PATCH /transactions/:id ──────────────────────────────────

export const updateTransaction = asyncHandler(async (req, res) => {
  const input = req.body as UpdateTransactionInput;
  const transaction = await transactionService.updateTransaction(req.params['id']!, input);

  sendSuccess({ res, message: 'Transaction updated', data: { transaction } });
});

// ─── DELETE /transactions/:id  (soft delete) ─────────────────

export const deleteTransaction = asyncHandler(async (req, res) => {
  await transactionService.softDeleteTransaction(req.params['id']!);
  sendNoContent(res);
});
