import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApp, loggedAgent, postOrder, prisma, resetDb, validOrder } from './helpers.js';

const app = buildApp();
beforeEach(resetDb);

const account = { name: 'Maria Teste', email: 'maria@example.com', password: 'senha-segura' };

describe('conta', () => {
  it('cadastra, mantém a sessão em cookie httpOnly e encerra', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send(account).expect(201);
    expect(res.headers['set-cookie']![0]).toMatch(/HttpOnly.*SameSite=Lax/);
    expect(JSON.stringify(res.body)).not.toMatch(/password|senha/i);

    expect((await agent.get('/api/auth/me')).body.user.email).toBe(account.email);
    await agent.post('/api/auth/logout').expect(204);
    expect((await agent.get('/api/auth/me')).body.user).toBeNull();
    expect(await prisma.session.count()).toBe(0);
  });

  it('não guarda senha nem token em texto puro', async () => {
    const res = await request(app).post('/api/auth/register').send(account);
    const token = /session=([^;]+)/.exec(res.headers['set-cookie']![0]!)![1]!;
    expect((await prisma.user.findFirstOrThrow()).passwordHash).not.toContain(account.password);
    expect((await prisma.session.findFirstOrThrow()).tokenHash).not.toBe(token);
  });

  it('entra com a senha certa e dá a mesma resposta para e-mail ou senha errados', async () => {
    await request(app).post('/api/auth/register').send(account);
    const login = (body: object) => request(app).post('/api/auth/login').send(body);
    await login({ email: 'MARIA@example.com', password: account.password }).expect(200);
    const wrongPassword = await login({ email: account.email, password: 'errada' }).expect(401);
    const wrongEmail = await login({ email: 'x@example.com', password: 'errada' }).expect(401);
    expect(wrongEmail.body).toEqual(wrongPassword.body);
  });

  it('recusa e-mail repetido e senha curta', async () => {
    await request(app).post('/api/auth/register').send(account).expect(201);
    await request(app).post('/api/auth/register').send(account).expect(409);
    await request(app).post('/api/auth/register').send({ ...account, password: '123' }).expect(422);
  });

  it('ignora sessão expirada', async () => {
    const agent = await loggedAgent(app, 'a@example.com');
    await prisma.session.updateMany({ data: { expiresAt: new Date(0) } });
    await agent.get('/api/orders').expect(401);
  });
});

describe('dono do pedido', () => {
  it('esconde o pedido e o pagamento de outras pessoas', async () => {
    const owner = await loggedAgent(app, 'dona@example.com');
    const other = await loggedAgent(app, 'outra@example.com');
    const { id } = (await postOrder(app, validOrder(), randomUUID(), owner)).body.order;
    const paymentId = (await owner.post(`/api/orders/${id}/payments`).expect(201)).body.payment.id;

    for (const client of [other, request(app)]) {
      await client.get(`/api/orders/${id}`).expect(404);
      await client.post(`/api/orders/${id}/payments`).expect(404);
      await client.get(`/api/payments/${paymentId}`).expect(404);
      await client.post(`/api/dev/payments/${paymentId}/simulate`).send({ result: 'SUCCEEDED' }).expect(404);
    }
    await owner.get(`/api/orders/${id}`).expect(200);
  });

  it('não devolve o pedido de outra pessoa pela chave de idempotência', async () => {
    const key = randomUUID();
    const owner = await loggedAgent(app, 'dona@example.com');
    await postOrder(app, validOrder(), key, owner).expect(201);
    await postOrder(app, validOrder(), key).expect(409);
  });
});

describe('histórico', () => {
  it('exige login', async () => {
    await request(app).get('/api/orders').expect(401);
  });

  it('pagina só os pedidos da pessoa, do mais novo ao mais antigo', async () => {
    const agent = await loggedAgent(app, 'a@example.com');
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.unshift((await postOrder(app, validOrder(), randomUUID(), agent)).body.order.id);
    await postOrder(app);

    const first = (await agent.get('/api/orders?pageSize=2').expect(200)).body;
    const second = (await agent.get('/api/orders?pageSize=2&page=2').expect(200)).body;
    expect(first.pagination).toEqual({ page: 1, pageSize: 2, total: 3, totalPages: 2 });
    expect([...first.orders, ...second.orders].map((o: { id: string }) => o.id)).toEqual(ids);
  });

  it('filtra por status e serviço', async () => {
    const agent = await loggedAgent(app, 'a@example.com');
    const { id } = (await postOrder(app, validOrder(), randomUUID(), agent)).body.order;
    await postOrder(app, validOrder(), randomUUID(), agent);
    await prisma.order.update({ where: { id }, data: { status: 'PAID' } });

    const total = async (query: string) => (await agent.get(`/api/orders?${query}`).expect(200)).body.pagination.total;
    expect(await total('status=PAID')).toBe(1);
    expect(await total('service=landing-page')).toBe(2);
    expect(await total('service=outro')).toBe(0);
  });

  it('recusa filtros inválidos', async () => {
    const agent = await loggedAgent(app, 'a@example.com');
    for (const query of ['status=X', 'page=0', 'pageSize=1000']) await agent.get(`/api/orders?${query}`).expect(422);
  });
});
