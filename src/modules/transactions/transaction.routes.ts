/**
 * PATH: src/modules/transactions/transaction.routes.ts
 *
 * RBAC per endpoint:
 *   GET    /            → VIEWER, ANALYST, ADMIN  (all authenticated)
 *   GET    /:id         → VIEWER, ANALYST, ADMIN
 *   POST   /            → ANALYST, ADMIN
 *   PATCH  /:id         → ANALYST, ADMIN
 *   DELETE /:id         → ADMIN only
 *
 * Mounted at /api/transactions in app.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireAdmin, requireAnalystOrAbove } from '../../middleware/role.middleware';
import { validate } from '../../middleware/validate';
import {
  createTransactionSchema,
  updateTransactionSchema,
  listTransactionsQuerySchema,
} from './transaction.schema';
import * as transactionController from './transaction.controller';

const router = Router();

// All transaction routes require a valid token
router.use(authenticate);

/**
 * @route   GET /api/transactions
 * @desc    List transactions with filters, sorting, and pagination
 * @access  All authenticated roles
 * @query   type, category, search, dateFrom, dateTo, minAmount, maxAmount,
 *          createdById, page, limit, sortBy, sortOrder
 */
router.get(
  '/',
  validate(listTransactionsQuerySchema, 'query'),
  transactionController.listTransactions
);

/**
 * @route   GET /api/transactions/:id
 * @access  All authenticated roles
 */
router.get('/:id', transactionController.getTransactionById);

/**
 * @route   POST /api/transactions
 * @access  Analyst, Admin
 */
router.post(
  '/',
  requireAnalystOrAbove,
  validate(createTransactionSchema),
  transactionController.createTransaction
);

/**
 * @route   PATCH /api/transactions/:id
 * @access  Analyst, Admin
 */
router.patch(
  '/:id',
  requireAnalystOrAbove,
  validate(updateTransactionSchema),
  transactionController.updateTransaction
);

/**
 * @route   DELETE /api/transactions/:id
 * @desc    Soft delete — sets deletedAt, record is never removed from DB
 * @access  Admin only
 */
router.delete('/:id', requireAdmin, transactionController.deleteTransaction);

export default router;
