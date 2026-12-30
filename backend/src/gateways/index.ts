import type { PrismaClient } from '@prisma/client';
import type { Env } from '../config/env.js';
import { MockGateway } from './mock.js';
import { PagsmileGateway } from './pagsmile.js';
import type { PaymentGateway } from './PaymentGateway.js';

export function createGateway(env: Env, prisma: PrismaClient): PaymentGateway {
  if (env.PAYMENT_GATEWAY === 'mock') return new MockGateway(prisma);
  // loadEnv já garantiu que estas variáveis existem neste modo.
  return new PagsmileGateway({
    baseUrl: env.PAGSMILE_BASE_URL,
    appId: env.PAGSMILE_APP_ID!,
    securityKey: env.PAGSMILE_SECURITY_KEY!,
    notifyUrl: env.PAGSMILE_NOTIFY_URL!,
  });
}
