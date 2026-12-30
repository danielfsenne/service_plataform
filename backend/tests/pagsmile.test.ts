import { describe, expect, it, vi } from 'vitest';
import { envSchema } from '../src/config/env.js';
import { PagsmileGateway } from '../src/gateways/pagsmile.js';
import { GatewayError, InvalidWebhookError } from '../src/gateways/PaymentGateway.js';
import { signWebhook } from '../src/gateways/signature.js';

// Respostas montadas a partir da documentação oficial; não houve chamada ao sandbox real.
function build(json: unknown, status = 200) {
  const fetchFn = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(json), { status }));
  const config = { baseUrl: 'https://gateway.test', appId: 'app', securityKey: 'key', notifyUrl: 'https://api.test/hook' };
  return { gateway: new PagsmileGateway(config, fetchFn), fetchFn };
}

const input = {
  outTradeNo: 'abc',
  amountCents: 129005,
  description: 'Landing page',
  customer: { id: 'o1', name: 'Maria', email: 'maria@example.com', phone: '11987654321', cpf: '52998224725' },
};

const query = { code: '10000', trade_no: 'T1', out_trade_no: 'abc', order_amount: '1290.05', order_currency: 'BRL' };

describe('PagsmileGateway', () => {
  it('cria o PIX no formato documentado', async () => {
    const { gateway, fetchFn } = build({ code: '10000', trade_no: 'T1', qr_code: '000201' });
    expect(await gateway.createPix(input)).toEqual({ tradeNo: 'T1', qrCode: '000201', expiresAt: null });

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(String(url)).toBe('https://gateway.test/trade/pay');
    expect(new Headers(init!.headers).get('Authorization')).toBe('Basic YXBwOmtleQ==');
    const body = JSON.parse(init!.body as string);
    expect(body).toMatchObject({ app_id: 'app', method: 'PIX', order_amount: '1290.05', order_currency: 'BRL' });
    expect(body.timestamp).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
  });

  it.each([
    ['SUCCESS', 'SUCCEEDED'],
    ['PROCESSING', 'PENDING'],
    ['REFUSED', 'FAILED'],
    ['CANCEL', 'CANCELED'],
    ['EXPIRED', 'EXPIRED'],
    ['STATUS_NOVO', 'PENDING'],
  ])('traduz %s para %s', async (trade_status, expected) => {
    const { gateway } = build({ ...query, trade_status });
    expect(await gateway.getTransaction('abc')).toMatchObject({ status: expected, amountCents: 129005 });
  });

  it('transforma recusas e respostas inesperadas em GatewayError', async () => {
    await expect(build({ code: '40002' }, 400).gateway.createPix(input)).rejects.toThrow(GatewayError);
    await expect(build({ code: '10000' }).gateway.createPix(input)).rejects.toThrow(GatewayError);
  });

  it('confere assinatura e app_id do webhook', () => {
    const { gateway } = build({});
    const raw = Buffer.from('{"app_id":"app", "out_trade_no":"abc"}');
    const signature = signWebhook(raw, 'key');
    expect(gateway.verifyWebhook(raw, signature)).toEqual({ outTradeNo: 'abc' });
    expect(() => gateway.verifyWebhook(Buffer.concat([raw, Buffer.from(' ')]), signature)).toThrow(InvalidWebhookError);

    const other = Buffer.from('{"app_id":"outro","out_trade_no":"abc"}');
    expect(() => gateway.verifyWebhook(other, signWebhook(other, 'key'))).toThrow(InvalidWebhookError);
  });
});

it('exige as credenciais no modo pagsmile', () => {
  expect(envSchema.safeParse({ DATABASE_URL: 'x', PAYMENT_GATEWAY: 'pagsmile' }).success).toBe(false);
  expect(envSchema.safeParse({ DATABASE_URL: 'x', PAYMENT_GATEWAY: 'mock' }).success).toBe(true);
});
