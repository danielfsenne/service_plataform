import { createHash } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { isValidCpf } from '../lib/cpf.js';
import { AppError, notFound } from '../lib/errors.js';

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

export class OrderService {
  constructor(private readonly prisma: PrismaClient) {}

  /** A mesma chave com os mesmos dados devolve o pedido já criado, sem duplicar. */
  async create(input: CreateOrderInput, idempotencyKey: string) {
    const requestHash = createHash('sha256').update(JSON.stringify(input)).digest('hex');

    const existing = await this.findByKey(idempotencyKey, requestHash);
    if (existing) return { order: existing, created: false };

    const service = await this.prisma.service.findFirst({ where: { slug: input.serviceSlug, active: true } });
    if (!service) throw notFound('Serviço não encontrado.');

    try {
      const order = await this.prisma.order.create({
        data: {
          serviceId: service.id,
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

  async get(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { service: true, payments: { orderBy: { attempt: 'desc' }, take: 1 } },
    });
    if (!order) throw notFound('Pedido não encontrado.');
    return order;
  }

  private async findByKey(idempotencyKey: string, requestHash: string) {
    const order = await this.prisma.order.findUnique({ where: { idempotencyKey } });
    if (order && order.requestHash !== requestHash) {
      throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'Esta chave já foi usada com outros dados.');
    }
    return order;
  }
}

export const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
