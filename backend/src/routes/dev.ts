import { Router } from 'express';
import { z } from 'zod';
import type { MockGateway } from '../gateways/mock.js';
import { AppError } from '../lib/errors.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import type { PaymentService } from '../services/paymentService.js';
import type { PrismaClient } from '@prisma/client';
import { presentPayment } from './presenters.js';

const simulateSchema = z.strictObject({ result: z.enum(['SUCCEEDED', 'FAILED', 'CANCELED', 'EXPIRED']) });

/** SIMULAÇÃO: rotas registradas somente com PAYMENT_GATEWAY=mock. */
export function devRouter(prisma: PrismaClient, gateway: MockGateway, payments: PaymentService) {
  const router = Router();

  router.post('/payments/:id/simulate', asyncHandler(async (req, res) => {
    const { result } = simulateSchema.parse(req.body);
    const payment = await prisma.payment.findUnique({ where: { id: req.params.id! } });
    if (payment?.status !== 'PENDING') {
      throw new AppError(409, 'PAYMENT_NOT_PENDING', 'Só é possível simular um pagamento pendente.');
    }
    // Segue o mesmo caminho de um webhook real, incluindo a conferência da assinatura.
    const { rawBody, signature } = await gateway.simulate(payment.outTradeNo, result);
    await payments.handleWebhook(rawBody, signature);
    res.json({ payment: presentPayment(await payments.get(payment.id)) });
  }));

  return router;
}
