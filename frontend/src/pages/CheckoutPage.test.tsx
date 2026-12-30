import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, ApiError, type Order, type Payment, type Service } from '../api/client';
import { CheckoutPage } from './CheckoutPage';

const service: Service = {
  slug: 'landing-page',
  name: 'Landing page',
  summary: 'Resumo',
  description: 'Descrição',
  priceCents: 129000,
  deliveryDays: 15,
  includes: [],
};

beforeEach(() => {
  vi.spyOn(api, 'getService').mockResolvedValue(service);
  vi.spyOn(api, 'startPayment').mockResolvedValue({} as Payment);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function renderCheckout() {
  render(
    <MemoryRouter initialEntries={['/checkout/landing-page']}>
      <Routes>
        <Route path="/checkout/:slug" element={<CheckoutPage />} />
        <Route path="/pedidos/:id" element={<p>Tela do pedido</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return screen.findByRole('button', { name: /pagar/i });
}

async function fillForm() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Nome completo'), 'Maria Teste');
  await user.type(screen.getByLabelText('E-mail'), 'maria@example.com');
  await user.type(screen.getByLabelText('Telefone com DDD'), '11987654321');
  await user.type(screen.getByLabelText('CPF'), '52998224725');
  await user.type(screen.getByLabelText('O que você precisa?'), 'Uma página para minha loja.');
  return user;
}

it('mostra os erros e não envia o formulário vazio', async () => {
  const createOrder = vi.spyOn(api, 'createOrder');
  await userEvent.click(await renderCheckout());
  expect(await screen.findByText('Informe um CPF válido.')).toBeTruthy();
  expect(screen.getByLabelText('CPF').getAttribute('aria-invalid')).toBe('true');
  // O foco vai para o primeiro campo com erro.
  expect(document.activeElement).toBe(screen.getByLabelText('Nome completo'));
  expect(createOrder).not.toHaveBeenCalled();
});

it('formata os campos, cria o pedido e vai para a tela de pagamento', async () => {
  const createOrder = vi.spyOn(api, 'createOrder').mockResolvedValue({ id: 'pedido-1' } as Order);
  const button = await renderCheckout();
  const user = await fillForm();
  expect((screen.getByLabelText('CPF') as HTMLInputElement).value).toBe('529.982.247-25');
  expect((screen.getByLabelText('Telefone com DDD') as HTMLInputElement).value).toBe('(11) 98765-4321');
  await user.click(button);
  expect(await screen.findByText('Tela do pedido')).toBeTruthy();
  expect(createOrder.mock.calls[0]![0]).toMatchObject({ serviceSlug: 'landing-page' });
  expect(api.startPayment).toHaveBeenCalledWith('pedido-1');
});

it('mostra a falha e reenvia com a mesma chave de idempotência', async () => {
  const createOrder = vi
    .spyOn(api, 'createOrder')
    .mockRejectedValueOnce(new ApiError(0, 'Sem conexão.'))
    .mockResolvedValueOnce({ id: 'pedido-1' } as Order);
  const button = await renderCheckout();
  const user = await fillForm();
  await user.click(button);
  expect((await screen.findByRole('alert')).textContent).toBe('Sem conexão.');
  await user.click(button);
  await screen.findByText('Tela do pedido');
  expect(createOrder.mock.calls[0]![1]).toBe(createOrder.mock.calls[1]![1]);
});
