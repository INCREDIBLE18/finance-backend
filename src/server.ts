/**
 * PATH: src/server.ts
 *
 * Entry point — creates the Express app, binds it to a port,
 * and handles graceful shutdown on SIGTERM / SIGINT.
 *
 * Graceful shutdown ensures:
 *  - No new connections are accepted after the signal
 *  - In-flight requests finish before the process exits
 *  - Prisma disconnects cleanly (no connection pool warnings)
 */

import { PrismaClient } from '@prisma/client';
import { createApp } from './app';
import { env } from './config/env';

const prisma = new PrismaClient();

async function bootstrap() {
  // Verify DB connection before accepting any traffic
  try {
    await prisma.$connect();
    console.log('✅ Database connected');
  } catch (err) {
    console.error('❌ Database connection failed:', err);
    process.exit(1);
  }

  const app = createApp();

  const server = app.listen(env.PORT, () => {
    console.log(`\n🚀 Finance Backend running`);
    console.log(`   Environment : ${env.NODE_ENV}`);
    console.log(`   Port        : ${env.PORT}`);
    console.log(`   API         : http://localhost:${env.PORT}/api`);
    console.log(`   Docs        : http://localhost:${env.PORT}/api/docs`);
    console.log(`   Health      : http://localhost:${env.PORT}/health\n`);
  });

  // ── Graceful shutdown ────────────────────────────────────────

  async function shutdown(signal: string) {
    console.log(`\n${signal} received — shutting down gracefully...`);

    server.close(async () => {
      console.log('HTTP server closed');
      await prisma.$disconnect();
      console.log('Database disconnected');
      console.log('Shutdown complete');
      process.exit(0);
    });

    // Force exit after 10s if graceful shutdown hangs
    setTimeout(() => {
      console.error('Graceful shutdown timed out — forcing exit');
      process.exit(1);
    }, 10_000);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Catch unhandled promise rejections — log and exit cleanly
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Promise Rejection:', reason);
    shutdown('unhandledRejection');
  });
}

bootstrap();
