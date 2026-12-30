import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  GatewayError,
  type CreatePixInput,
  type GatewayTransaction,
  type PaymentGateway,
} from '../src/gateways/PaymentGateway.js';
import { signWebhook, verifySignature } from '../src/gateways/signature.js';
import { buildApp, postOrder, prisma, resetDb, startPayment } from './helpers.js';

const SECRET = 'segredo-de-teste';

/** Gateway controlado pelo teste, diferente do mock da aplicação. */
class FakeGateway implements PaymentGateway {
  readonly name = 'fake';
  failCreate = false;
  failQuery = false;
  created = 0;
  override: Partial<GatewayTransaction> = {};
  private amounts = new Map<string, number>();

  async createPix(input: CreatePixInput) {
    this.created += 1;
    if (this.failCreate) throw new GatewayError('fora do ar');
    this.amounts.set(input.outTradeNo, input.amountCents);
    return { tradeNo: 'T1', qrCode: 'QR', expiresAt: null };
  }

  async getTransaction(outTradeNo: string): Promise<GatewayTransaction> {
    if (this.failQuery) throw new GatewayError('fora do ar');
    const amountCents = this.amounts.get(outTradeNo)!;
    return { outTradeNo, tradeNo: 'T1', amountCents, currency: 'BRL', status: 'PENDING', ...this.override };
  }

  verifyWebhook(rawBody: Buffer, signature: string | undefined) {
    verifySignature(rawBody, signature, SECRET);
    return { outTradeNo: JSON.parse(rawBody.toString()).out_trade_no as string };
  }
}

let gateway: FakeGateway;
let app: ReturnType<typeof buildApp>;

beforeEach(async () => {
  await resetDb();
  gateway = new FakeGateway();
  app = buildApp(gateway);
});

async function sendWebhook(paymentId: string, secret = SECRET) {
  const { outTradeNo } = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  const body = JSON.stringify({ out_trade_no: outTradeNo, trade_status: 'SUCCESS' });
  return request(app)
    .post('/api/webhooks/pagsmile')
    .set('Content-Type', 'application/json')
    .set('Pagsmile-Signature', signWebhook(Buffer.from(body), secret))
    .send(body);
}

const orderStatus = async (id: string) => (await prisma.order.findUniqueOrThrow({ where: { id } })).status;
const paymentStatus = async (id: string) => (await prisma.payment.findUniqueOrThrow({ where: { id } })).status;

describe('início do pagamento', () => {
  it('devolve a cobrança ativa em vez de criar outra', async () => {
    const { orderId, paymentId } = await startPayment(app);
    const { body } = await request(app).post(`/api/orders/${orderId}/payments`).expect(200);
    expect(body.payment.id).toBe(paymentId);
    expect(gateway.created).toBe(1);
  });

  it('cria uma única cobrança para cliques simultâneos', async () => {
    const { id } = (await postOrder(app)).body.order;
    await Promise.all([1, 2, 3].map(() => request(app).post(`/api/orders/${id}/payments`)));
    expect(gateway.created).toBe(1);
    expect(await prisma.payment.count()).toBe(1);
  });

  it('responde 502 se o gateway falhar e permite tentar de novo', async () => {
    const { id } = (await postOrder(app)).body.order;
    gateway.failCreate = true;
    await request(app).post(`/api/orders/${id}/payments`).expect(502);
    gateway.failCreate = false;
    const { body } = await request(app).post(`/api/orders/${id}/payments`).expect(201);
    expect(body.payment).toMatchObject({ attempt: 2, status: 'PENDING' });
  });

  it('não cobra um pedido já pago', async () => {
    const { orderId, paymentId } = await startPayment(app);
    gateway.override = { status: 'SUCCEEDED' };
    await sendWebhook(paymentId);
    await request(app).post(`/api/orders/${orderId}/payments`).expect(409);
  });
});

describe('webhook', () => {
  it('aprova depois de confirmar no gateway', async () => {
    const { orderId, paymentId } = await startPayment(app);
    gateway.override = { status: 'SUCCEEDED' };
    const res = await sendWebhook(paymentId);
    expect(res.status).toBe(200);
    expect(res.text).toBe('success');
    expect(await orderStatus(orderId)).toBe('PAID');
  });

  it('rejeita assinatura inválida ou ausente', async () => {
    const { orderId, paymentId } = await startPayment(app);
    gateway.override = { status: 'SUCCEEDED' };
    expect((await sendWebhook(paymentId, 'outro-segredo')).status).toBe(401);
    await request(app).post('/api/webhooks/pagsmile').send({}).expect(401);
    expect(await orderStatus(orderId)).toBe('PENDING');
  });

  it('não confia no status do webhook se o gateway não confirmar', async () => {
    const { orderId, paymentId } = await startPayment(app);
    await sendWebhook(paymentId);
    expect(await orderStatus(orderId)).toBe('PENDING');
  });

  it.each([{ amountCents: 1 }, { currency: 'USD' }, { outTradeNo: 'outro' }])(
    'não aprova com dados divergentes: %o',
    async (divergence) => {
      const { orderId, paymentId } = await startPayment(app);
      gateway.override = { status: 'SUCCEEDED', ...divergence };
      await sendWebhook(paymentId);
      expect(await orderStatus(orderId)).toBe('PENDING');
    },
  );

  it('ignora repetição e evento atrasado após a aprovação', async () => {
    const { orderId, paymentId } = await startPayment(app);
    gateway.override = { status: 'SUCCEEDED' };
    await sendWebhook(paymentId);
    await sendWebhook(paymentId);
    gateway.override = { status: 'EXPIRED' };
    await sendWebhook(paymentId);
    expect(await paymentStatus(paymentId)).toBe('SUCCEEDED');
    expect(await orderStatus(orderId)).toBe('PAID');
  });

  it('responde 502 se a confirmação falhar, para o gateway reenviar', async () => {
    const { paymentId } = await startPayment(app);
    gateway.failQuery = true;
    expect((await sendWebhook(paymentId)).status).toBe(502);
    expect(await paymentStatus(paymentId)).toBe('PENDING');
  });
});

describe('consulta', () => {
  it('atualiza pelo gateway mesmo sem webhook', async () => {
    const { orderId, paymentId } = await startPayment(app);
    gateway.override = { status: 'SUCCEEDED' };
    const { body } = await request(app).get(`/api/payments/${paymentId}`).expect(200);
    expect(body.payment).toMatchObject({ status: 'SUCCEEDED', qrCode: null });
    expect(await orderStatus(orderId)).toBe('PAID');
  });

  it('mantém o último estado se o gateway estiver fora', async () => {
    const { paymentId } = await startPayment(app);
    gateway.failQuery = true;
    const { body } = await request(app).get(`/api/payments/${paymentId}`).expect(200);
    expect(body.payment.status).toBe('PENDING');
  });
});

describe('simulador', () => {
  it.each(['SUCCEEDED', 'FAILED', 'CANCELED', 'EXPIRED'])('leva o pagamento a %s', async (result) => {
    const mockApp = buildApp();
    const { orderId, paymentId } = await startPayment(mockApp);
    const { body } = await request(mockApp).post(`/api/dev/payments/${paymentId}/simulate`).send({ result }).expect(200);
    expect(body.payment.status).toBe(result);
    expect(await orderStatus(orderId)).toBe(result === 'SUCCEEDED' ? 'PAID' : 'PENDING');
  });

  it('não existe com outro gateway', async () => {
    const { paymentId } = await startPayment(app);
    await request(app).post(`/api/dev/payments/${paymentId}/simulate`).send({ result: 'SUCCEEDED' }).expect(404);
  });
});
