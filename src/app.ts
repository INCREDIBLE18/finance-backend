/**
 * PATH: src/app.ts
 *
 * Express application factory.
 * Separated from server.ts so the app can be imported in tests
 * without actually binding to a port.
 *
 * Middleware order matters:
 *   1. Security headers (helmet)
 *   2. CORS
 *   3. Compression
 *   4. Request logging (morgan)
 *   5. Rate limiting
 *   6. Body parsing
 *   7. Routes
 *   8. 404 handler
 *   9. Global error handler  ← must be last
 */

import express, { Application, Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { globalErrorHandler, notFoundHandler } from './middleware/error.handler';

// ── Route modules ─────────────────────────────────────────────
import authRoutes from './modules/auth/auth.routes';
import userRoutes from './modules/users/user.routes';
import transactionRoutes from './modules/transactions/transaction.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';

// ── Swagger spec ──────────────────────────────────────────────
const swaggerSpec = {
  openapi: '3.0.0',
  info: {
    title: 'Finance Dashboard API',
    version: '1.0.0',
    description: 'Backend API for the finance dashboard system with RBAC.\n\n**Demo credentials:**\n- Admin: `admin@finance.dev` / `Admin@123`\n- Analyst: `analyst@finance.dev` / `Analyst@123`\n- Viewer: `viewer@finance.dev` / `Viewer@123`',
  },
  servers: [{ url: '/api', description: 'API base' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      SuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string' },
          data: { type: 'object' },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string' },
        },
      },
      PaginationMeta: {
        type: 'object',
        properties: {
          page: { type: 'integer' },
          limit: { type: 'integer' },
          total: { type: 'integer' },
          totalPages: { type: 'integer' },
          hasNextPage: { type: 'boolean' },
          hasPrevPage: { type: 'boolean' },
        },
      },
      Transaction: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          amount: { type: 'number', example: 1500.00 },
          type: { type: 'string', enum: ['INCOME', 'EXPENSE'] },
          category: { type: 'string', example: 'Salary' },
          description: { type: 'string', nullable: true },
          date: { type: 'string', format: 'date-time' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
          createdBy: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              email: { type: 'string' },
            },
          },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          email: { type: 'string', format: 'email' },
          name: { type: 'string' },
          role: { type: 'string', enum: ['VIEWER', 'ANALYST', 'ADMIN'] },
          status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    // ── Auth ──────────────────────────────────────────────────
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new account',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'Jane Doe' },
                  email: { type: 'string', example: 'jane@example.com' },
                  password: { type: 'string', example: 'Secret@123' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Account created — returns user + token pair' },
          400: { description: 'Validation error' },
          409: { description: 'Email already exists' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Login and receive tokens',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'admin@finance.dev' },
                  password: { type: 'string', example: 'Admin@123' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Login successful — returns accessToken + refreshToken' },
          401: { description: 'Invalid credentials' },
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token → new token pair',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: {
                  refreshToken: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'New access + refresh tokens issued' },
          401: { description: 'Invalid or expired refresh token' },
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Invalidate refresh token (logout)',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: {
                  refreshToken: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Logged out successfully' },
        },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get current user profile',
        responses: {
          200: { description: 'Current user data' },
          401: { description: 'No token / invalid token' },
        },
      },
    },

    // ── Users ─────────────────────────────────────────────────
    '/users/me/profile': {
      get: {
        tags: ['Users'],
        summary: 'Get own profile (all roles)',
        responses: { 200: { description: 'User profile' } },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update own profile — name or password (all roles)',
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string', example: 'New Name' },
                  currentPassword: { type: 'string', example: 'OldPass@1' },
                  newPassword: { type: 'string', example: 'NewPass@1' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Profile updated' } },
      },
    },
    '/users': {
      get: {
        tags: ['Users'],
        summary: 'List all users — Admin only',
        parameters: [
          { name: 'role', in: 'query', schema: { type: 'string', enum: ['VIEWER', 'ANALYST', 'ADMIN'] } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Paginated user list' }, 403: { description: 'Forbidden' } },
      },
    },
    '/users/{id}': {
      get: {
        tags: ['Users'],
        summary: 'Get user by ID — Admin only',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'User data' }, 404: { description: 'Not found' } },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update user name — Admin only',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: { type: 'object', properties: { name: { type: 'string' } } },
            },
          },
        },
        responses: { 200: { description: 'User updated' } },
      },
      delete: {
        tags: ['Users'],
        summary: 'Delete user — Admin only',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 204: { description: 'Deleted' }, 403: { description: 'Cannot delete last admin' } },
      },
    },
    '/users/{id}/role': {
      patch: {
        tags: ['Users'],
        summary: 'Assign role — Admin only',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['role'],
                properties: { role: { type: 'string', enum: ['VIEWER', 'ANALYST', 'ADMIN'] } },
              },
            },
          },
        },
        responses: { 201: { description: 'Role updated' } },
      },
    },
    '/users/{id}/status': {
      patch: {
        tags: ['Users'],
        summary: 'Set user status — Admin only',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: { status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] } },
              },
            },
          },
        },
        responses: { 200: { description: 'Status updated' } },
      },
    },

    // ── Transactions ──────────────────────────────────────────
    '/transactions': {
      get: {
        tags: ['Transactions'],
        summary: 'List transactions with filters + pagination (all roles)',
        parameters: [
          { name: 'type', in: 'query', schema: { type: 'string', enum: ['INCOME', 'EXPENSE'] } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Search in description' },
          { name: 'dateFrom', in: 'query', schema: { type: 'string', format: 'date' }, example: '2024-01-01' },
          { name: 'dateTo', in: 'query', schema: { type: 'string', format: 'date' }, example: '2024-12-31' },
          { name: 'minAmount', in: 'query', schema: { type: 'number' } },
          { name: 'maxAmount', in: 'query', schema: { type: 'number' } },
          { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['date', 'amount', 'category', 'createdAt'], default: 'date' } },
          { name: 'sortOrder', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { 200: { description: 'Paginated transaction list' } },
      },
      post: {
        tags: ['Transactions'],
        summary: 'Create transaction — Analyst, Admin',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['amount', 'type', 'category', 'date'],
                properties: {
                  amount: { type: 'number', example: 2500.00 },
                  type: { type: 'string', enum: ['INCOME', 'EXPENSE'] },
                  category: { type: 'string', example: 'Salary' },
                  date: { type: 'string', format: 'date', example: '2024-03-15' },
                  description: { type: 'string', example: 'March salary payment' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Transaction created' },
          400: { description: 'Validation error' },
          403: { description: 'Forbidden — Viewer role' },
        },
      },
    },
    '/transactions/{id}': {
      get: {
        tags: ['Transactions'],
        summary: 'Get transaction by ID (all roles)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Transaction data' }, 404: { description: 'Not found' } },
      },
      patch: {
        tags: ['Transactions'],
        summary: 'Update transaction — Analyst, Admin',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  amount: { type: 'number' },
                  type: { type: 'string', enum: ['INCOME', 'EXPENSE'] },
                  category: { type: 'string' },
                  date: { type: 'string', format: 'date' },
                  description: { type: 'string', nullable: true },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Transaction updated' },
          403: { description: 'Forbidden' },
          404: { description: 'Not found' },
          410: { description: 'Transaction was soft-deleted' },
        },
      },
      delete: {
        tags: ['Transactions'],
        summary: 'Soft delete transaction — Admin only',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 204: { description: 'Deleted (soft)' }, 403: { description: 'Forbidden' } },
      },
    },

    // ── Dashboard ─────────────────────────────────────────────
    '/dashboard/summary': {
      get: {
        tags: ['Dashboard'],
        summary: 'Total income, expenses, net balance (all roles)',
        responses: {
          200: {
            description: 'Financial summary',
            content: {
              'application/json': {
                example: {
                  success: true,
                  data: {
                    totalIncome: 45000,
                    totalExpenses: 28000,
                    netBalance: 17000,
                    transactionCount: 40,
                    incomeCount: 10,
                    expenseCount: 30,
                  },
                },
              },
            },
          },
        },
      },
    },
    '/dashboard/by-category': {
      get: {
        tags: ['Dashboard'],
        summary: 'Per-category totals broken down by type (all roles)',
        responses: { 200: { description: 'Category totals array' } },
      },
    },
    '/dashboard/recent': {
      get: {
        tags: ['Dashboard'],
        summary: 'Most recent N transactions (all roles)',
        parameters: [
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 }, description: 'Max 50' },
        ],
        responses: { 200: { description: 'Recent transactions' } },
      },
    },
    '/dashboard/trends/monthly': {
      get: {
        tags: ['Dashboard'],
        summary: 'Monthly income vs expenses — Analyst, Admin',
        parameters: [
          { name: 'months', in: 'query', schema: { type: 'integer', default: 6 }, description: 'Months back, max 24' },
        ],
        responses: {
          200: { description: 'Monthly trend array with income, expenses, net per month' },
          403: { description: 'Forbidden — Viewer role' },
        },
      },
    },
    '/dashboard/trends/weekly': {
      get: {
        tags: ['Dashboard'],
        summary: 'Weekly income vs expenses — Analyst, Admin',
        parameters: [
          { name: 'weeks', in: 'query', schema: { type: 'integer', default: 8 }, description: 'Weeks back, max 52' },
        ],
        responses: {
          200: { description: 'Weekly trend array with income, expenses, net per week' },
          403: { description: 'Forbidden — Viewer role' },
        },
      },
    },
  },
};

// ─── App factory ──────────────────────────────────────────────

export function createApp(): Application {
  const app = express();

  // ── 1. Security headers ──────────────────────────────────────
  app.use(helmet());

  // ── 2. CORS ───────────────────────────────────────────────────
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (curl, Postman, server-to-server)
        if (!origin) return callback(null, true);
        if (env.CORS_ORIGINS.includes(origin)) return callback(null, true);
        callback(new Error(`CORS policy: origin ${origin} is not allowed`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // ── 3. Compression ───────────────────────────────────────────
  app.use(compression());

  // ── 4. Request logging ───────────────────────────────────────
  app.use(morgan(env.IS_PRODUCTION ? 'combined' : 'dev'));

  // ── 5. Rate limiting ─────────────────────────────────────────
  const limiter = rateLimit({
    windowMs: env.RATE_LIMIT.WINDOW_MS,
    max: env.RATE_LIMIT.MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many requests, please try again later',
    },
  });
  app.use('/api', limiter);

  // Stricter limiter for auth endpoints specifically
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20,                   // 20 attempts per window
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many auth attempts, please try again after 15 minutes',
    },
  });

  // ── 6. Body parsing ──────────────────────────────────────────
  app.use(express.json({ limit: '10kb' }));        // Reject oversized payloads
  app.use(express.urlencoded({ extended: true }));

  // ── 7. Health check (no auth, no rate limit) ─────────────────
  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      success: true,
      message: 'Server is running',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  // ── 8. API Docs ───────────────────────────────────────────────
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customSiteTitle: 'Finance API Docs',
  }));

  // ── 9. Routes ─────────────────────────────────────────────────
  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/transactions', transactionRoutes);
  app.use('/api/dashboard', dashboardRoutes);

  // ── 10. 404 + Global error handler ───────────────────────────
  // Order is critical — notFoundHandler must come before globalErrorHandler
  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
}