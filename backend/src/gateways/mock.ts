import { randomBytes } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import {
  GatewayError,
  InvalidWebhookError,
  type CreatePixInput,
  type CreatePixResult,
  type GatewayStatus,
  type GatewayTransaction,
  type PaymentGateway,
} from './PaymentGateway.js';
import { signWebhook, verifySignature } from './signature.js';

const EXPIRATION_MS = 30 * 60 * 1000;

export type SimulatedResult = Extract<GatewayStatus, 'SUCCEEDED' | 'FAILED' | 'CANCELED' | 'EXPIRED'>;

/** SIMULAÇÃO: imita um gateway PIX localmente. Nenhum dinheiro é movimentado. */
export class MockGateway implements PaymentGateway {
  readonly name = 'mock';
  // Gerado a cada inicialização: só este processo assina e confere os webhooks simulados.
  private readonly secret = randomBytes(32).toString('hex');

  constructor(private readonly prisma: PrismaClient) {}

  async createPix(input: CreatePixInput): Promise<CreatePixResult> {
    const transaction = await this.prisma.mockTransaction.create({
      data: {
        outTradeNo: input.outTradeNo,
        tradeNo: `MOCK-${randomBytes(6).toString('hex')}`,
        amountCents: input.amountCents,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + EXPIRATION_MS),
      },
    });
    return {
      tradeNo: transaction.tradeNo,
      // De propósito, não é um BR Code válido: nenhum banco aceita este código.
      qrCode: `SIMULACAO-PIX-SEM-VALOR-${transaction.tradeNo}`,
      expiresAt: transaction.expiresAt,
    };
  }

  async getTransaction(outTradeNo: string): Promise<GatewayTransaction> {
    const transaction = await this.prisma.mockTransaction.findUnique({ where: { outTradeNo } });
    if (!transaction) throw new GatewayError('transação simulada não encontrada');
    const expired = transaction.status === 'PENDING' && transaction.expiresAt <= new Date();
    return {
      outTradeNo,
      tradeNo: transaction.tradeNo,
      amountCents: transaction.amountCents,
      currency: 'BRL',
      status: expired ? 'EXPIRED' : (transaction.status as GatewayStatus),
    };
  }

  verifyWebhook(rawBody: Buffer, signature: string | undefined) {
    verifySignature(rawBody, signature, this.secret);
    const body = JSON.parse(rawBody.toString('utf8')) as { out_trade_no?: unknown };
    if (typeof body.out_trade_no !== 'string') throw new InvalidWebhookError('out_trade_no ausente');
    return { outTradeNo: body.out_trade_no };
  }

  /** Muda o estado no "gateway" e devolve o webhook assinado que ele enviaria. */
  async simulate(outTradeNo: string, status: SimulatedResult) {
    await this.prisma.mockTransaction.updateMany({ where: { outTradeNo, status: 'PENDING' }, data: { status } });
    const rawBody = Buffer.from(JSON.stringify({ out_trade_no: outTradeNo, trade_status: status }));
    return { rawBody, signature: signWebhook(rawBody, this.secret) };
  }
}
