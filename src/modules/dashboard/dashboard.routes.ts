/**
 * PATH: src/modules/dashboard/dashboard.routes.ts
 *
 * RBAC:
 *   Summary + category + recent → all authenticated roles (VIEWER included)
 *   Trends (monthly/weekly)     → ANALYST and ADMIN only
 *
 * Mounted at /api/dashboard in app.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireAnalystOrAbove } from '../../middleware/role.middleware';
import * as dashboardController from './dashboard.controller';

const router = Router();

router.use(authenticate);

/**
 * @route   GET /api/dashboard/summary
 * @desc    Total income, total expenses, net balance, counts
 * @access  All authenticated roles
 */
router.get('/summary', dashboardController.getSummary);

/**
 * @route   GET /api/dashboard/by-category
 * @desc    Per-category totals broken down by type
 * @access  All authenticated roles
 */
router.get('/by-category', dashboardController.getCategoryTotals);

/**
 * @route   GET /api/dashboard/recent
 * @desc    Most recent N transactions  (?limit=10, max 50)
 * @access  All authenticated roles
 */
router.get('/recent', dashboardController.getRecentTransactions);

/**
 * @route   GET /api/dashboard/trends/monthly
 * @desc    Month-by-month income vs expense  (?months=6, max 24)
 * @access  Analyst, Admin
 */
router.get('/trends/monthly', requireAnalystOrAbove, dashboardController.getMonthlyTrends);

/**
 * @route   GET /api/dashboard/trends/weekly
 * @desc    Week-by-week income vs expense  (?weeks=8, max 52)
 * @access  Analyst, Admin
 */
router.get('/trends/weekly', requireAnalystOrAbove, dashboardController.getWeeklyTrends);

export default router;
