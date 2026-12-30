import express, { Router } from 'express';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import type { PaymentService } from '../services/paymentService.js';

export function webhooksRouter(payments: PaymentService) {
  const router = Router();

  // express.raw preserva os bytes originais, necessários para conferir a assinatura.
  router.post('/pagsmile', express.raw({ type: () => true, limit: '100kb' }), asyncHandler(async (req, res) => {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    await payments.handleWebhook(rawBody, req.header('Pagsmile-Signature'));
    res.type('text/plain').send('success');
  }));

  return router;
}
