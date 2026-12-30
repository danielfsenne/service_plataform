import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { currentUserId, viewerOf } from '../middlewares/currentUser.js';
import { createOrderSchema, listOrdersSchema, type OrderService } from '../services/orderService.js';
import { presentOrder } from './presenters.js';

export function ordersRouter(orders: OrderService) {
  const router = Router();

  router.post('/', asyncHandler(async (req, res) => {
    const key = z.string().uuid().safeParse(req.header('Idempotency-Key'));
    if (!key.success) {
      throw new AppError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Envie o header Idempotency-Key com um UUID.');
    }
    const { order, created } = await orders.create(createOrderSchema.parse(req.body), key.data, viewerOf(res));
    res.status(created ? 201 : 200).json({ order: presentOrder(order) });
  }));

  router.get('/', asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const result = await orders.list(userId, listOrdersSchema.parse(req.query));
    res.json({ orders: result.orders.map(presentOrder), pagination: result.pagination });
  }));

  router.get('/:id', asyncHandler(async (req, res) => {
    res.json({ order: presentOrder(await orders.get(req.params.id!, viewerOf(res))) });
  }));

  return router;
}
