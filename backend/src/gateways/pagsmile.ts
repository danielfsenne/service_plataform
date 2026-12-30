import { z } from 'zod';
import {
  GatewayError,
  InvalidWebhookError,
  type CreatePixInput,
  type CreatePixResult,
  type GatewayStatus,
  type GatewayTransaction,
  type PaymentGateway,
} from './PaymentGateway.js';
import { verifySignature } from './signature.js';

export interface PagsmileConfig {
  baseUrl: string;
  appId: string;
  securityKey: string;
  notifyUrl: string;
}

const TIMEOUT_MS = 10_000;

const createResponseSchema = z.object({ trade_no: z.string().min(1), qr_code: z.string().min(1) });
const queryResponseSchema = z.object({
  trade_no: z.string(),
  out_trade_no: z.string(),
  trade_status: z.string(),
  order_amount: z.coerce.string(),
  order_currency: z.string(),
});
const webhookSchema = z.object({ app_id: z.string(), out_trade_no: z.string() });

// Status fora desta tabela não confirmam nada, por isso são lidos como PENDING.
// Ref.: https://docs.pagsmile.com/reference/payin/data/payin-status.md
const STATUS_MAP: Record<string, GatewayStatus> = {
  SUCCESS: 'SUCCEEDED',
  REFUSED: 'FAILED',
  CANCEL: 'CANCELED',
  EXPIRED: 'EXPIRED',
  REFUNDED: 'REFUNDED',
};

/** Integração com a API Payin do Pagsmile. Roda só no backend, pois usa a security key. */
export class PagsmileGateway implements PaymentGateway {
  readonly name = 'pagsmile';

  constructor(
    private readonly config: PagsmileConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  // Ref.: https://docs.pagsmile.com/reference/payin/submit-a-payin/brazil/pix.md
  async createPix(input: CreatePixInput): Promise<CreatePixResult> {
    const response = await this.post('/trade/pay', createResponseSchema, {
      method: 'PIX',
      out_trade_no: input.outTradeNo,
      notify_url: this.config.notifyUrl,
      subject: input.description,
      order_amount: (input.amountCents / 100).toFixed(2),
      order_currency: 'BRL',
      buyer_id: input.customer.id,
      customer: {
        name: input.customer.name,
        email: input.customer.email,
        phone: `55${input.customer.phone}`,
        identify: { type: 'CPF', number: input.customer.cpf },
      },
    });
    // A resposta documentada não informa a validade; a expiração chega pela consulta ou pelo webhook.
    return { tradeNo: response.trade_no, qrCode: response.qr_code, expiresAt: null };
  }

  // Ref.: https://docs.pagsmile.com/reference/payin/payin-detail.md
  async getTransaction(outTradeNo: string): Promise<GatewayTransaction> {
    const response = await this.post('/trade/query', queryResponseSchema, { out_trade_no: outTradeNo });
    return {
      outTradeNo: response.out_trade_no,
      tradeNo: response.trade_no,
      amountCents: Math.round(Number(response.order_amount) * 100),
      currency: response.order_currency,
      status: STATUS_MAP[response.trade_status] ?? 'PENDING',
    };
  }

  // Ref.: https://docs.pagsmile.com/reference/payin/notification/security.md
  verifyWebhook(rawBody: Buffer, signature: string | undefined) {
    verifySignature(rawBody, signature, this.config.securityKey);
    let json: unknown;
    try {
      json = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new InvalidWebhookError('corpo não é JSON');
    }
    const body = webhookSchema.safeParse(json);
    if (!body.success || body.data.app_id !== this.config.appId) {
      throw new InvalidWebhookError('conteúdo inesperado');
    }
    return { outTradeNo: body.data.out_trade_no };
  }

  private async post<T>(path: string, schema: z.ZodType<T>, body: Record<string, unknown>): Promise<T> {
    const { appId, securityKey, baseUrl } = this.config;
    let status: number;
    let json: unknown;
    try {
      const response = await this.fetchFn(new URL(path, baseUrl), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          Authorization: `Basic ${Buffer.from(`${appId}:${securityKey}`).toString('base64')}`,
        },
        body: JSON.stringify({ app_id: appId, timestamp: formatTimestamp(new Date()), ...body }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = response.status;
      json = await response.json();
    } catch (cause) {
      throw new GatewayError(`Pagsmile não respondeu em ${path}`, { cause });
    }

    const { code, sub_code: subCode } = (json ?? {}) as { code?: unknown; sub_code?: unknown };
    if (status !== 200 || code !== '10000') {
      throw new GatewayError(`Pagsmile recusou ${path}: http=${status} code=${code} sub_code=${subCode}`);
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new GatewayError(`Resposta inesperada do Pagsmile em ${path}`);
    return parsed.data;
  }
}

/** "yyyy-MM-dd HH:mm:ss" em UTC. A documentação não informa o fuso; confirmar no sandbox. */
const formatTimestamp = (date: Date) => date.toISOString().slice(0, 19).replace('T', ' ');
