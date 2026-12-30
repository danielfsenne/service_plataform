import { Router } from 'express';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { viewerOf } from '../middlewares/currentUser.js';
import type { PaymentService } from '../services/paymentService.js';
import { presentPayment } from './presenters.js';

export function paymentsRouter(payments: PaymentService) {
  const router = Router();

  router.post('/orders/:id/payments', asyncHandler(async (req, res) => {
    const { payment, created } = await payments.start(req.params.id!, viewerOf(res));
    res.status(created ? 201 : 200).json({ payment: presentPayment(payment) });
  }));

  router.get('/payments/:id', asyncHandler(async (req, res) => {
    res.json({ payment: presentPayment(await payments.get(req.params.id!, viewerOf(res))) });
  }));

  return router;
}
