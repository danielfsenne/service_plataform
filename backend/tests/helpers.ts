import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { MockGateway } from '../src/gateways/mock.js';
import type { PaymentGateway } from '../src/gateways/PaymentGateway.js';

export const prisma = new PrismaClient();

export const buildApp = (gateway: PaymentGateway = new MockGateway(prisma)) =>
  createApp({ env: loadEnv(), prisma, gateway });

export type App = ReturnType<typeof buildApp>;

export async function resetDb() {
  await prisma.payment.deleteMany();
  await prisma.order.deleteMany();
  await prisma.mockTransaction.deleteMany();
  await prisma.user.deleteMany();
  await prisma.service.deleteMany();
  await prisma.service.create({
    data: {
      slug: 'landing-page',
      name: 'Landing page',
      summary: 'Resumo',
      description: 'Descrição',
      priceCents: 129000,
      deliveryDays: 15,
      includes: 'Item 1\nItem 2',
    },
  });
}

export const validOrder = () => ({
  serviceSlug: 'landing-page',
  customer: { name: 'Maria Teste', email: 'maria@example.com', phone: '(11) 98765-4321', cpf: '529.982.247-25' },
  briefing: 'Preciso de uma página para minha loja.',
});

export type Agent = ReturnType<typeof request.agent>;

/** Cliente que guarda cookies, já logado com uma conta nova. */
export async function loggedAgent(app: App, email: string): Promise<Agent> {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ name: 'Pessoa Teste', email, password: 'senha-segura' }).expect(201);
  return agent;
}

export const postOrder = (app: App, body: object = validOrder(), key: string = randomUUID(), agent?: Agent) =>
  (agent ?? request(app)).post('/api/orders').set('Idempotency-Key', key).send(body);

export async function startPayment(app: App) {
  const orderId = (await postOrder(app)).body.order.id as string;
  const { body } = await request(app).post(`/api/orders/${orderId}/payments`).expect(201);
  return { orderId, paymentId: body.payment.id as string };
}
