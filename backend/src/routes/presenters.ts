import type { Order, Payment, Service } from '@prisma/client';
import { maskCpf } from '../lib/cpf.js';

// Só o que a tela precisa: chaves de idempotência e dados internos não saem da API.
export const presentPayment = (payment: Payment) => ({
  id: payment.id,
  orderId: payment.orderId,
  attempt: payment.attempt,
  gateway: payment.gateway,
  status: payment.status,
  amountCents: payment.amountCents,
  currency: payment.currency,
  qrCode: payment.status === 'PENDING' ? payment.qrCode : null,
  expiresAt: payment.expiresAt,
  createdAt: payment.createdAt,
});

export const presentOrder = (order: Order & { service?: Service; payments?: Payment[] }) => ({
  id: order.id,
  status: order.status,
  serviceSlug: order.service?.slug,
  serviceName: order.serviceName,
  amountCents: order.amountCents,
  customer: { name: order.customerName, email: order.customerEmail, cpf: maskCpf(order.customerCpf) },
  createdAt: order.createdAt,
  payment: order.payments?.[0] ? presentPayment(order.payments[0]) : null,
});
