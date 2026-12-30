import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { isValidCpf } from '../lib/cpf.js';
import { AppError, notFound } from '../lib/errors.js';
import { isUniqueViolation } from '../lib/prisma.js';

const onlyDigits = (value: string) => value.replace(/\D/g, '');

// strictObject rejeita campos extras: um "amount" enviado pelo navegador gera erro 422.
export const createOrderSchema = z.strictObject({
  serviceSlug: z.string().min(1).max(100),
  customer: z.strictObject({
    name: z.string().trim().min(3, 'Informe seu nome completo.').max(100),
    email: z.string().trim().toLowerCase().max(150).email('Informe um e-mail válido.'),
    phone: z
      .string()
      .max(20)
      .transform(onlyDigits)
      .refine((v) => /^\d{10,11}$/.test(v), 'Informe um telefone com DDD.'),
    cpf: z.string().max(14).transform(onlyDigits).refine(isValidCpf, 'Informe um CPF válido.'),
  }),
  briefing: z.string().trim().min(10, 'Conte um pouco mais (mínimo de 10 caracteres).').max(1000),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const listOrdersSchema = z.object({
  status: z.enum(['PENDING', 'PAID', 'REFUNDED']).optional(),
  service: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(5),
});

export type ListOrdersInput = z.infer<typeof listOrdersSchema>;

/** Quem faz a requisição: o id da pessoa logada ou null. */
export type Viewer = string | null;

/**
 * Pedido feito com login só é visível para o dono. Pedido sem login é acessado pelo link.
 * Responde 404, e não 403, para não confirmar que o pedido existe.
 */
export function assertCanView(order: { userId: string | null }, viewer: Viewer) {
  if (order.userId && order.userId !== viewer) throw notFound('Pedido não encontrado.');
}

export class OrderService {
  constructor(private readonly prisma: PrismaClient) {}

  /** A mesma chave com os mesmos dados devolve o pedido já criado, sem duplicar. */
  async create(input: CreateOrderInput, idempotencyKey: string, viewer: Viewer) {
    const requestHash = createHash('sha256').update(JSON.stringify([viewer, input])).digest('hex');

    const existing = await this.findByKey(idempotencyKey, requestHash);
    if (existing) return { order: existing, created: false };

    const service = await this.prisma.service.findFirst({ where: { slug: input.serviceSlug, active: true } });
    if (!service) throw notFound('Serviço não encontrado.');

    try {
      const order = await this.prisma.order.create({
        data: {
          serviceId: service.id,
          userId: viewer,
          serviceName: service.name,
          amountCents: service.priceCents,
          customerName: input.customer.name,
          customerEmail: input.customer.email,
          customerPhone: input.customer.phone,
          customerCpf: input.customer.cpf,
          briefing: input.briefing,
          idempotencyKey,
          requestHash,
        },
      });
      return { order, created: true };
    } catch (err) {
      // Duas requisições simultâneas com a mesma chave: a segunda usa o pedido da primeira.
      if (!isUniqueViolation(err)) throw err;
      const order = await this.findByKey(idempotencyKey, requestHash);
      if (!order) throw err;
      return { order, created: false };
    }
  }

  async get(id: string, viewer: Viewer) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { service: true, payments: { orderBy: { attempt: 'desc' }, take: 1 } },
    });
    if (!order) throw notFound('Pedido não encontrado.');
    assertCanView(order, viewer);
    return order;
  }

  async list(userId: string, { status, service, page, pageSize }: ListOrdersInput) {
    const where = { userId, status, service: service ? { slug: service } : undefined };
    const [total, orders] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        include: { service: true, payments: { orderBy: { attempt: 'desc' }, take: 1 } },
        // O id desempata pedidos do mesmo instante, para nenhum se repetir entre páginas.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { orders, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
  }

  private async findByKey(idempotencyKey: string, requestHash: string) {
    const order = await this.prisma.order.findUnique({ where: { idempotencyKey } });
    if (order && order.requestHash !== requestHash) {
      throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'Esta chave já foi usada com outros dados.');
    }
    return order;
  }
}
