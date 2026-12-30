import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createGateway } from './gateways/index.js';
import { logger } from './lib/logger.js';

const env = loadEnv();
const prisma = new PrismaClient();
const gateway = createGateway(env, prisma);

const server = createApp({ env, prisma, gateway }).listen(env.PORT, () => {
  logger.info({ port: env.PORT, gateway: gateway.name }, 'API no ar');
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => void prisma.$disconnect().then(() => process.exit(0)));
  });
}
