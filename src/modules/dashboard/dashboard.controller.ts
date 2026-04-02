/**
 * PATH: src/modules/dashboard/dashboard.controller.ts
 */

import { Request, Response, NextFunction } from 'express';
import * as dashboardService from './dashboard.service';
import { sendSuccess } from '../../utils/response';

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };

// ─── GET /dashboard/summary ───────────────────────────────────

export const getSummary = asyncHandler(async (_req, res) => {
  const summary = await dashboardService.getSummary();
  sendSuccess({ res, message: 'Summary fetched', data: summary });
});

// ─── GET /dashboard/by-category ──────────────────────────────

export const getCategoryTotals = asyncHandler(async (_req, res) => {
  const categories = await dashboardService.getCategoryTotals();
  sendSuccess({ res, message: 'Category totals fetched', data: { categories } });
});

// ─── GET /dashboard/trends/monthly ───────────────────────────

export const getMonthlyTrends = asyncHandler(async (req, res) => {
  const monthsBack = Math.min(
    parseInt(req.query['months'] as string, 10) || 6,
    24 // cap at 24 months
  );
  const trends = await dashboardService.getMonthlyTrends(monthsBack);
  sendSuccess({ res, message: 'Monthly trends fetched', data: { trends } });
});

// ─── GET /dashboard/trends/weekly ────────────────────────────

export const getWeeklyTrends = asyncHandler(async (req, res) => {
  const weeksBack = Math.min(
    parseInt(req.query['weeks'] as string, 10) || 8,
    52 // cap at 52 weeks
  );
  const trends = await dashboardService.getWeeklyTrends(weeksBack);
  sendSuccess({ res, message: 'Weekly trends fetched', data: { trends } });
});

// ─── GET /dashboard/recent ────────────────────────────────────

export const getRecentTransactions = asyncHandler(async (req, res) => {
  const limit = Math.min(
    parseInt(req.query['limit'] as string, 10) || 10,
    50 // cap at 50
  );
  const transactions = await dashboardService.getRecentTransactions(limit);
  sendSuccess({ res, message: 'Recent transactions fetched', data: { transactions } });
});
