import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { logger } from './lib/logger.js';

const env = loadEnv();
const prisma = new PrismaClient();

const server = createApp({ env, prisma }).listen(env.PORT, () => {
  logger.info({ port: env.PORT, gateway: env.PAYMENT_GATEWAY }, 'API no ar');
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => void prisma.$disconnect().then(() => process.exit(0)));
  });
}
