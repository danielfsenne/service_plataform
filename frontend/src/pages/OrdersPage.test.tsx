import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, type Order, type Service } from '../api/client';
import { AuthProvider } from '../lib/auth';
import { OrdersPage } from './OrdersPage';

const order = {
  id: 'abcdef12-0000',
  serviceName: 'Landing page',
  amountCents: 129000,
  status: 'PAID',
  createdAt: '2026-12-30T12:00:00Z',
} as Order;

beforeEach(() => {
  vi.spyOn(api, 'listServices').mockResolvedValue([{ slug: 'landing-page', name: 'Landing page' } as Service]);
  vi.spyOn(api, 'listOrders').mockImplementation(async (query) => ({
    orders: [order],
    pagination: { page: Number(query.get('page') ?? 1), pageSize: 5, total: 7, totalPages: 2 },
  }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderPage() {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/pedidos']}>
        <Routes>
          <Route path="/pedidos" element={<OrdersPage />} />
          <Route path="/entrar" element={<p>Tela de login</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

const lastQuery = () => vi.mocked(api.listOrders).mock.lastCall![0].toString();

it('leva ao login quem não entrou na conta', async () => {
  vi.spyOn(api, 'me').mockResolvedValue(null);
  renderPage();
  expect(await screen.findByText('Tela de login')).toBeTruthy();
});

it('muda de página e volta à primeira ao filtrar', async () => {
  vi.spyOn(api, 'me').mockResolvedValue({ id: '1', name: 'Maria', email: 'maria@example.com' });
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Próxima' }));
  expect(await screen.findByText(/Página 2 de 2/)).toBeTruthy();
  expect(lastQuery()).toBe('page=2');

  await userEvent.selectOptions(screen.getByLabelText('Status'), 'PAID');
  expect(await screen.findByText(/Página 1 de 2/)).toBeTruthy();
  expect(lastQuery()).toBe('status=PAID');
});
