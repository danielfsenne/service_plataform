import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApp, postOrder, prisma, resetDb, validOrder } from './helpers.js';

const app = buildApp();
beforeEach(resetDb);

describe('catálogo', () => {
  it('lista os serviços ativos', async () => {
    const res = await request(app).get('/api/services').expect(200);
    expect(res.body.services).toHaveLength(1);
    expect(res.body.services[0]).toMatchObject({ slug: 'landing-page', includes: ['Item 1', 'Item 2'] });
  });

  it('responde 404 para serviço inexistente', async () => {
    const res = await request(app).get('/api/services/nao-existe').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('pedidos', () => {
  it('cria o pedido com o preço do banco e mascara o CPF', async () => {
    const { body } = await postOrder(app).expect(201);
    expect(body.order).toMatchObject({ status: 'PENDING', amountCents: 129000 });
    expect(body.order.customer.cpf).toBe('***.982.247-**');
  });

  it('recusa um valor enviado pelo cliente', async () => {
    await postOrder(app, { ...validOrder(), amountCents: 1 }).expect(422);
    expect(await prisma.order.count()).toBe(0);
  });

  it('aponta os campos inválidos', async () => {
    const order = validOrder();
    order.customer.cpf = '111.111.111-11';
    order.customer.email = 'invalido';
    const { body } = await postOrder(app, order).expect(422);
    expect(Object.keys(body.error.fields).sort()).toEqual(['customer.cpf', 'customer.email']);
  });

  it('exige a chave de idempotência', async () => {
    await request(app).post('/api/orders').send(validOrder()).expect(400);
  });

  it('não duplica o pedido ao repetir a mesma chave, mesmo em paralelo', async () => {
    const key = randomUUID();
    const responses = await Promise.all([1, 2, 3].map(() => postOrder(app, validOrder(), key)));
    expect(new Set(responses.map((r) => r.body.order.id)).size).toBe(1);
    expect(await prisma.order.count()).toBe(1);
  });

  it('recusa a mesma chave com dados diferentes', async () => {
    const key = randomUUID();
    await postOrder(app, validOrder(), key).expect(201);
    await postOrder(app, { ...validOrder(), briefing: 'Outro pedido, bem diferente.' }, key).expect(409);
  });

  it('responde 400 para JSON malformado', async () => {
    await request(app).post('/api/orders').set('Content-Type', 'application/json').send('{').expect(400);
  });
});
