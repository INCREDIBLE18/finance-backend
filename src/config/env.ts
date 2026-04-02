/**
 * PATH: src/config/env.ts
 *
 * Centralised, typed environment configuration.
 * Fails fast at startup if any required variable is missing —
 * better to crash immediately than to fail mysteriously at runtime.
 */

import dotenv from 'dotenv';
dotenv.config();

function required(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optional(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

function optionalNumber(key: string, fallback: number): number {
  const value = process.env[key];
  if (!value) return fallback;
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) throw new Error(`Environment variable ${key} must be a number`);
  return parsed;
}

export const env = {
  NODE_ENV: optional('NODE_ENV', 'development'),
  PORT: optionalNumber('PORT', 3000),
  IS_PRODUCTION: optional('NODE_ENV', 'development') === 'production',

  DATABASE_URL: required('DATABASE_URL'),

  JWT: {
    ACCESS_SECRET: required('JWT_ACCESS_SECRET'),
    REFRESH_SECRET: required('JWT_REFRESH_SECRET'),
    ACCESS_EXPIRES_IN: optional('JWT_ACCESS_EXPIRES_IN', '15m'),
    REFRESH_EXPIRES_IN: optional('JWT_REFRESH_EXPIRES_IN', '7d'),
  },

  RATE_LIMIT: {
    WINDOW_MS: optionalNumber('RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000), // 15 min
    MAX: optionalNumber('RATE_LIMIT_MAX', 100),
  },

  CORS_ORIGINS: optional('CORS_ORIGINS', 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim()),
} as const;
