import { resolve } from 'node:path';
import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Env } from './config/env.js';
import { MockGateway } from './gateways/mock.js';
import type { PaymentGateway } from './gateways/PaymentGateway.js';
import { AppError } from './lib/errors.js';
import { logger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { currentUser } from './middlewares/currentUser.js';
import { authRouter } from './routes/auth.js';
import { devRouter } from './routes/dev.js';
import { docsRouter } from './routes/docs.js';
import { ordersRouter } from './routes/orders.js';
import { paymentsRouter } from './routes/payments.js';
import { servicesRouter } from './routes/services.js';
import { webhooksRouter } from './routes/webhooks.js';
import { AuthService } from './services/authService.js';
import { OrderService } from './services/orderService.js';
import { PaymentService } from './services/paymentService.js';

export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
  gateway: PaymentGateway;
}

export function createApp({ env, prisma, gateway }: AppDeps) {
  const auth = new AuthService(prisma);
  const orders = new OrderService(prisma);
  const payments = new PaymentService(prisma, gateway);

  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(pinoHttp({ logger }));
  // A aplicação roda em HTTP local; forçar HTTPS quebraria a página do Swagger em alguns navegadores.
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
  app.use(cors({ origin: env.FRONTEND_URL }));

  // Antes do express.json, que consumiria o corpo bruto usado na assinatura.
  app.use('/api/webhooks', webhooksRouter(payments));
  app.use(express.json({ limit: '20kb' }));

  app.use(currentUser(auth));

  // Limita só a criação de pedidos e cobranças; as consultas da tela são frequentes.
  app.use(
    '/api/orders',
    rateLimit({
      windowMs: 60_000,
      limit: env.NODE_ENV === 'test' ? 1000 : 30,
      skip: (req) => req.method !== 'POST',
      standardHeaders: true,
      legacyHeaders: false,
      handler: (_req, _res, next) =>
        next(new AppError(429, 'TOO_MANY_REQUESTS', 'Muitas tentativas. Aguarde um minuto.')),
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', gateway: gateway.name });
  });
  app.use('/api/docs', docsRouter());
  app.use('/api/auth', authRouter(auth, env));
  app.use('/api/services', servicesRouter(prisma));
  app.use('/api/orders', ordersRouter(orders));
  app.use('/api', paymentsRouter(payments));
  if (gateway instanceof MockGateway) app.use('/api/dev', devRouter(gateway, payments));

  app.use('/api', notFoundHandler);

  if (env.STATIC_DIR) {
    const root = resolve(env.STATIC_DIR);
    app.use(express.static(root));
    // As rotas do site são resolvidas no navegador.
    app.get('*', (_req, res) => res.sendFile('index.html', { root }));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
