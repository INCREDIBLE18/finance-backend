# Finance Dashboard Backend

A production-structured REST API for a finance dashboard system with role-based access control (RBAC), financial record management, and analytics.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 20 (LTS) |
| Framework | Express.js |
| Language | TypeScript (strict mode) |
| ORM | Prisma |
| Database | PostgreSQL |
| Auth | JWT (access + refresh token rotation) |
| Validation | Zod |
| API Docs | Swagger UI |
| Testing | Jest + Supertest |

---

## Project Structure

```
finance-backend/
├── prisma/
│   ├── schema.prisma          # DB schema — models, enums, indexes
│   └── seed.ts                # Demo data (3 users + 40 transactions)
├── src/
│   ├── config/
│   │   └── env.ts             # Typed env vars — fails fast if missing
│   ├── middleware/
│   │   ├── auth.middleware.ts  # JWT verification → req.user
│   │   ├── role.middleware.ts  # RBAC guard factory
│   │   ├── validate.ts         # Zod schema validation
│   │   └── error.handler.ts    # Global error + 404 handler
│   ├── utils/
│   │   ├── errors.ts           # AppError subclasses
│   │   ├── response.ts         # Standardized response envelope
│   │   └── pagination.ts       # Pagination helpers
│   ├── types/
│   │   └── express.d.ts        # Augments req.user type
│   ├── modules/
│   │   ├── auth/               # Register, login, refresh, logout, /me
│   │   ├── users/              # User CRUD, role + status management
│   │   ├── transactions/       # Financial record CRUD + filters
│   │   └── dashboard/          # Aggregations and analytics
│   ├── app.ts                  # Express app factory
│   └── server.ts               # Entry point + graceful shutdown
└── tests/
    ├── auth.test.ts
    ├── transactions.test.ts
    └── dashboard.test.ts
```

---

## Setup

### Prerequisites
- Node.js 20+
- PostgreSQL (local, Docker, or a free cloud instance like [neon.tech](https://neon.tech))

### Steps

```bash
# 1. Clone and install
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env — fill in DATABASE_URL and generate JWT secrets:
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# 3. Run DB migrations
npm run db:migrate

# 4. Seed demo data
npm run db:seed

# 5. Start development server
npm run dev
```

Server starts at `http://localhost:3000`

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | ✅ | Secret for signing access tokens |
| `JWT_REFRESH_SECRET` | ✅ | Secret for signing (unused — refresh tokens are random) |
| `JWT_ACCESS_EXPIRES_IN` | No | Access token TTL (default: `15m`) |
| `JWT_REFRESH_EXPIRES_IN` | No | Refresh token TTL (default: `7d`) |
| `PORT` | No | HTTP port (default: `3000`) |
| `NODE_ENV` | No | `development` or `production` |
| `CORS_ORIGINS` | No | Comma-separated allowed origins |
| `RATE_LIMIT_MAX` | No | Max requests per window (default: `100`) |

---

## API Reference

Base URL: `http://localhost:3000/api`  
Interactive docs: `http://localhost:3000/api/docs`

### Authentication

All protected routes require:
```
Authorization: Bearer <accessToken>
```

### Response Envelope

Every response follows this shape:

```json
{
  "success": true,
  "message": "...",
  "data": { ... },
  "meta": { "page": 1, "limit": 20, "total": 40, "totalPages": 2 }
}
```

---

### Auth — `/api/auth`

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/register` | Public | Create account (defaults to VIEWER) |
| POST | `/login` | Public | Returns access + refresh tokens |
| POST | `/refresh` | Public | Rotate refresh token → new pair |
| POST | `/logout` | Public | Invalidate refresh token |
| GET | `/me` | All roles | Current user profile |

**Login example:**
```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@finance.dev","password":"Admin@123"}'
```

---

### Users — `/api/users`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/me/profile` | All roles | Own profile |
| PATCH | `/me/profile` | All roles | Update own name/password |
| GET | `/` | Admin | List all users (filterable) |
| GET | `/:id` | Admin | Get user by ID |
| PATCH | `/:id` | Admin | Update user name |
| PATCH | `/:id/role` | Admin | Change user role |
| PATCH | `/:id/status` | Admin | Activate/deactivate user |
| DELETE | `/:id` | Admin | Delete user |

**List users query params:** `role`, `status`, `search`, `page`, `limit`

---

### Transactions — `/api/transactions`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/` | All roles | List with filters + pagination |
| GET | `/:id` | All roles | Get single transaction |
| POST | `/` | Analyst, Admin | Create transaction |
| PATCH | `/:id` | Analyst, Admin | Update transaction |
| DELETE | `/:id` | Admin | Soft delete |

**List query params:**

| Param | Type | Example |
|---|---|---|
| `type` | `INCOME` \| `EXPENSE` | `?type=INCOME` |
| `category` | string | `?category=Rent` |
| `search` | string | `?search=salary` |
| `dateFrom` | ISO date | `?dateFrom=2024-01-01` |
| `dateTo` | ISO date | `?dateTo=2024-03-31` |
| `minAmount` | number | `?minAmount=100` |
| `maxAmount` | number | `?maxAmount=5000` |
| `sortBy` | `date` \| `amount` \| `category` \| `createdAt` | `?sortBy=amount` |
| `sortOrder` | `asc` \| `desc` | `?sortOrder=asc` |
| `page` | number | `?page=2` |
| `limit` | number (max 100) | `?limit=10` |

---

### Dashboard — `/api/dashboard`

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/summary` | All roles | Income, expenses, net balance |
| GET | `/by-category` | All roles | Per-category totals |
| GET | `/recent` | All roles | Recent N transactions (`?limit=10`) |
| GET | `/trends/monthly` | Analyst, Admin | Monthly income vs expenses (`?months=6`) |
| GET | `/trends/weekly` | Analyst, Admin | Weekly income vs expenses (`?weeks=8`) |

---

## Roles & Permissions

| Action | Viewer | Analyst | Admin |
|---|---|---|---|
| View transactions | ✅ | ✅ | ✅ |
| View summary + categories + recent | ✅ | ✅ | ✅ |
| Create transactions | ❌ | ✅ | ✅ |
| Update transactions | ❌ | ✅ | ✅ |
| View trend analytics | ❌ | ✅ | ✅ |
| Soft delete transactions | ❌ | ❌ | ✅ |
| Manage users | ❌ | ❌ | ✅ |
| Assign roles | ❌ | ❌ | ✅ |

---

## Demo Credentials (after seed)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@finance.dev` | `Admin@123` |
| Analyst | `analyst@finance.dev` | `Analyst@123` |
| Viewer | `viewer@finance.dev` | `Viewer@123` |

---

## Running Tests

Tests require the seeded database to be available (the seeded users are used for login in tests).

```bash
npm test
```

Tests use the same database as development. Each test suite cleans up only the records it creates and leaves seed data untouched.

---

## Design Decisions & Assumptions

### Soft Delete
Financial records use soft delete (`deletedAt` timestamp). Records are never removed from the database. This preserves audit history and allows recovery. Deleted records return `404` in API responses and are excluded from all dashboard calculations.

### Refresh Token Strategy
Refresh tokens are cryptographically random hex strings (not JWTs) stored as bcrypt hashes in the database. A raw token has no value without the hash to compare against. On every `/refresh` call, the old token is deleted and a new pair is issued (rotation), limiting the damage window if a token is leaked.

### Decimal Precision
Transaction amounts use PostgreSQL's `Decimal(12, 2)` type (not `float`). Floats lose precision with financial math. Prisma returns `Decimal` objects which are serialized to plain JS numbers in API responses.

### Access Token Lifetime
Access tokens expire in 15 minutes. This is intentionally short — if an access token is leaked, it's valid for at most 15 minutes. The refresh token flow handles silent re-authentication on the client side.

### Role Guard as Factory
`requireRole('ADMIN', 'ANALYST')` generates middleware at route definition time. Routes read like policy statements — no logic inside route files, just declarations.

### User Enumeration Protection
The login endpoint returns the same `401 Invalid email or password` response regardless of whether the email exists or the password is wrong. It also runs `bcrypt.compare` either way (against a dummy hash if user not found) to prevent timing-based user enumeration.

### Last Admin Protection
Deleting the last admin account is rejected. An admin cannot change their own role or deactivate themselves. This prevents accidental system lockout.

### Prisma + Raw SQL
Prisma ORM is used for all CRUD operations. Raw SQL (`$queryRaw`) is used only for the monthly/weekly trend queries where `DATE_TRUNC` and `EXTRACT` are required — Prisma's `groupBy` does not support date functions directly.
