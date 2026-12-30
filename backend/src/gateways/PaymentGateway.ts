/** Situação do pagamento em termos do nosso domínio, igual para qualquer gateway. */
export type GatewayStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED' | 'EXPIRED' | 'REFUNDED';

export interface CreatePixInput {
  outTradeNo: string;
  amountCents: number;
  description: string;
  customer: { id: string; name: string; email: string; phone: string; cpf: string };
}

export interface CreatePixResult {
  tradeNo: string;
  qrCode: string;
  expiresAt: Date | null;
}

export interface GatewayTransaction {
  outTradeNo: string;
  tradeNo: string;
  amountCents: number;
  currency: string;
  status: GatewayStatus;
}

/** Contrato que isola a regra de negócio dos detalhes de cada gateway. */
export interface PaymentGateway {
  readonly name: string;
  createPix(input: CreatePixInput): Promise<CreatePixResult>;
  getTransaction(outTradeNo: string): Promise<GatewayTransaction>;
  /** Confere a assinatura e devolve só o identificador; o status é sempre consultado no gateway. */
  verifyWebhook(rawBody: Buffer, signature: string | undefined): { outTradeNo: string };
}

/** O gateway não respondeu ou recusou a chamada. */
export class GatewayError extends Error {}

/** A notificação não veio do gateway ou foi alterada. */
export class InvalidWebhookError extends Error {}
