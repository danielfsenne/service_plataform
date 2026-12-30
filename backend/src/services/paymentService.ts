import { randomUUID } from 'node:crypto';
import type { Payment, PrismaClient } from '@prisma/client';
import { AppError, notFound } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { isUniqueViolation } from '../lib/prisma.js';
import {
  InvalidWebhookError,
  type GatewayStatus,
  type GatewayTransaction,
  type PaymentGateway,
} from '../gateways/PaymentGateway.js';
import { assertCanView, type Viewer } from './orderService.js';

export type PaymentStatus = 'CREATED' | GatewayStatus;

const ACTIVE: PaymentStatus[] = ['CREATED', 'PENDING'];
const FINAL_RESULTS: GatewayStatus[] = ['SUCCEEDED', 'FAILED', 'CANCELED', 'EXPIRED', 'REFUNDED'];

/**
 * Transições permitidas. Um pagamento aprovado só pode virar reembolso.
 * Falha, cancelamento e expiração aceitam aprovação tardia: se o gateway confirma
 * que o dinheiro entrou, ignorar isso prejudicaria o cliente.
 */
const TRANSITIONS: Record<PaymentStatus, GatewayStatus[]> = {
  CREATED: ['PENDING', ...FINAL_RESULTS],
  PENDING: FINAL_RESULTS,
  FAILED: ['SUCCEEDED'],
  CANCELED: ['SUCCEEDED'],
  EXPIRED: ['SUCCEEDED'],
  SUCCEEDED: ['REFUNDED'],
  REFUNDED: [],
};

// A tela consulta a cada 3 s; isto evita repassar todas as consultas ao gateway.
const MIN_CHECK_INTERVAL_MS = 5_000;
// Depois disso, um pagamento sem resposta do gateway é tratado como interrompido.
const STUCK_AFTER_MS = 60_000;

export class PaymentService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly gateway: PaymentGateway,
  ) {}

  /** Inicia o PIX, ou devolve o que já está em andamento. */
  async start(orderId: string, viewer: Viewer): Promise<{ payment: Payment; created: boolean }> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, include: { service: true } });
    if (!order) throw notFound('Pedido não encontrado.');
    assertCanView(order, viewer);

    let latest = await this.findLatest(orderId);
    if (latest) latest = await this.refresh(latest);
    if (latest && ACTIVE.includes(latest.status as PaymentStatus)) return { payment: latest, created: false };

    // Reconsulta o pedido: o refresh acima pode ter acabado de confirmar o pagamento.
    const { status } = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    if (status !== 'PENDING') {
      throw new AppError(409, 'ORDER_NOT_PAYABLE', 'Este pedido já foi pago.');
    }

    let payment: Payment;
    try {
      // Gravado antes de chamar o gateway: se algo falhar no meio, resta o registro para conciliar.
      payment = await this.prisma.payment.create({
        data: {
          orderId,
          attempt: (latest?.attempt ?? 0) + 1,
          gateway: this.gateway.name,
          outTradeNo: randomUUID().replaceAll('-', ''),
          amountCents: order.amountCents,
        },
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      return { payment: (await this.findLatest(orderId))!, created: false };
    }

    try {
      const pix = await this.gateway.createPix({
        outTradeNo: payment.outTradeNo,
        amountCents: payment.amountCents,
        description: order.serviceName,
        customer: {
          id: order.id,
          name: order.customerName,
          email: order.customerEmail,
          phone: order.customerPhone,
          cpf: order.customerCpf,
        },
      });
      await this.prisma.payment.update({ where: { id: payment.id }, data: pix });
      await this.changeStatus(payment, 'PENDING');
    } catch (err) {
      logger.error({ err, paymentId: payment.id }, 'falha ao criar PIX');
      await this.changeStatus(payment, 'FAILED');
      throw new AppError(502, 'GATEWAY_ERROR', 'Não foi possível iniciar o pagamento. Tente novamente.');
    }
    return { payment: await this.find(payment.id), created: true };
  }

  async get(id: string, viewer: Viewer): Promise<Payment> {
    const payment = await this.find(id);
    assertCanView(payment.order, viewer);
    return this.refresh(payment);
  }

  async handleWebhook(rawBody: Buffer, signature: string | undefined): Promise<void> {
    let outTradeNo: string;
    try {
      ({ outTradeNo } = this.gateway.verifyWebhook(rawBody, signature));
    } catch (err) {
      if (!(err instanceof InvalidWebhookError)) throw err;
      logger.warn({ reason: err.message }, 'webhook rejeitado');
      throw new AppError(401, 'INVALID_SIGNATURE', 'Assinatura inválida.');
    }

    const payment = await this.prisma.payment.findUnique({ where: { outTradeNo } });
    if (!payment) {
      // Reenviar não resolveria, então a notificação é aceita e só registrada.
      logger.warn({ outTradeNo }, 'webhook de pagamento desconhecido');
      return;
    }
    // O webhook é só um aviso. Se a consulta falhar, o erro faz o gateway reenviar depois.
    try {
      await this.sync(payment);
    } catch (err) {
      logger.error({ err, paymentId: payment.id }, 'falha ao conciliar webhook');
      throw new AppError(502, 'GATEWAY_ERROR', 'Não foi possível confirmar o pagamento.');
    }
  }

  /** Atualiza um pagamento em andamento. Se o gateway estiver fora, mantém o último estado. */
  private async refresh(payment: Payment): Promise<Payment> {
    const now = Date.now();
    if (payment.status === 'CREATED' && now - payment.createdAt.getTime() > STUCK_AFTER_MS) {
      await this.changeStatus(payment, 'FAILED');
      return this.find(payment.id);
    }
    const checkedRecently = payment.checkedAt && now - payment.checkedAt.getTime() < MIN_CHECK_INTERVAL_MS;
    if (payment.status !== 'PENDING' || checkedRecently) return payment;

    try {
      await this.sync(payment);
    } catch (err) {
      logger.warn({ err, paymentId: payment.id }, 'consulta ao gateway falhou');
    }
    return this.find(payment.id);
  }

  private async sync(payment: Payment): Promise<void> {
    await this.prisma.payment.update({ where: { id: payment.id }, data: { checkedAt: new Date() } });
    const transaction = await this.gateway.getTransaction(payment.outTradeNo);
    if (!matches(payment, transaction)) {
      logger.error({ paymentId: payment.id, transaction }, 'dados do gateway divergem do pagamento');
      return;
    }
    await this.changeStatus(payment, transaction.status);
  }

  /** Único ponto que altera status. Pagamento e pedido mudam juntos ou não mudam. */
  private async changeStatus(payment: Payment, next: GatewayStatus): Promise<void> {
    const allowedFrom = (Object.keys(TRANSITIONS) as PaymentStatus[]).filter((s) => TRANSITIONS[s].includes(next));
    await this.prisma.$transaction(async (tx) => {
      // A condição no WHERE torna eventos repetidos, atrasados ou simultâneos inofensivos.
      const { count } = await tx.payment.updateMany({
        where: { id: payment.id, status: { in: allowedFrom } },
        data: { status: next },
      });
      if (count === 0) return;
      if (next === 'SUCCEEDED') await tx.order.update({ where: { id: payment.orderId }, data: { status: 'PAID' } });
      if (next === 'REFUNDED') await tx.order.update({ where: { id: payment.orderId }, data: { status: 'REFUNDED' } });
      logger.info({ paymentId: payment.id, status: next }, 'status do pagamento alterado');
    });
  }

  private findLatest(orderId: string) {
    return this.prisma.payment.findFirst({ where: { orderId }, orderBy: { attempt: 'desc' } });
  }

  private async find(id: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id }, include: { order: true } });
    if (!payment) throw notFound('Pagamento não encontrado.');
    return payment;
  }
}

const matches = (payment: Payment, transaction: GatewayTransaction) =>
  transaction.outTradeNo === payment.outTradeNo &&
  transaction.amountCents === payment.amountCents &&
  transaction.currency === payment.currency;
