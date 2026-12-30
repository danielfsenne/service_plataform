import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Env } from './config/env.js';
import { logger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { ordersRouter } from './routes/orders.js';
import { servicesRouter } from './routes/services.js';
import { OrderService } from './services/orderService.js';

export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
}

export function createApp({ env, prisma }: AppDeps) {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(pinoHttp({ logger }));
  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_URL }));
  app.use(express.json({ limit: '20kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', gateway: env.PAYMENT_GATEWAY });
  });
  app.use('/api/services', servicesRouter(prisma));
  app.use('/api/orders', ordersRouter(new OrderService(prisma)));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
