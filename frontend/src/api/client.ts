export interface Service {
  slug: string;
  name: string;
  summary: string;
  description: string;
  priceCents: number;
  deliveryDays: number;
  includes: string[];
}

export type PaymentStatus = 'CREATED' | 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED' | 'EXPIRED' | 'REFUNDED';

export interface Payment {
  id: string;
  gateway: string;
  status: PaymentStatus;
  amountCents: number;
  qrCode: string | null;
  expiresAt: string | null;
}

export interface Order {
  id: string;
  status: 'PENDING' | 'PAID' | 'REFUNDED';
  serviceName: string;
  amountCents: number;
  createdAt: string;
  customer: { name: string; email: string; cpf: string };
  payment: Payment | null;
}

export interface OrderPage {
  orders: Order[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface NewOrder {
  serviceSlug: string;
  customer: { name: string; email: string; phone: string; cpf: string };
  briefing: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init.headers },
    });
    // 204 não tem corpo.
    body = response.status === 204 ? undefined : await response.json();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(0, 'Não conseguimos falar com o servidor. Verifique sua conexão e tente de novo.');
  }
  if (!response.ok) {
    const error = (body as { error?: { message?: string; fields?: Record<string, string> } }).error;
    throw new ApiError(response.status, error?.message ?? 'Algo deu errado. Tente novamente.', error?.fields);
  }
  return body as T;
}

const post = (body?: unknown, headers?: Record<string, string>): RequestInit => ({
  method: 'POST',
  headers,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const api = {
  me: () => request<{ user: User | null }>('/auth/me').then((r) => r.user),
  register: (data: { name: string; email: string; password: string }) =>
    request<{ user: User }>('/auth/register', post(data)).then((r) => r.user),
  login: (data: { email: string; password: string }) =>
    request<{ user: User }>('/auth/login', post(data)).then((r) => r.user),
  logout: () => request<void>('/auth/logout', post()),
  listServices: (signal?: AbortSignal) =>
    request<{ services: Service[] }>('/services', { signal }).then((r) => r.services),
  getService: (slug: string, signal?: AbortSignal) =>
    request<{ service: Service }>(`/services/${encodeURIComponent(slug)}`, { signal }).then((r) => r.service),
  createOrder: (order: NewOrder, idempotencyKey: string) =>
    request<{ order: Order }>('/orders', post(order, { 'Idempotency-Key': idempotencyKey })).then((r) => r.order),
  listOrders: (query: URLSearchParams, signal?: AbortSignal) =>
    request<OrderPage>(`/orders?${query}`, { signal }),
  getOrder: (id: string, signal?: AbortSignal) =>
    request<{ order: Order }>(`/orders/${encodeURIComponent(id)}`, { signal }).then((r) => r.order),
  startPayment: (orderId: string) =>
    request<{ payment: Payment }>(`/orders/${orderId}/payments`, post()).then((r) => r.payment),
  getPayment: (id: string) => request<{ payment: Payment }>(`/payments/${id}`).then((r) => r.payment),
  simulatePayment: (id: string, result: PaymentStatus) =>
    request<{ payment: Payment }>(`/dev/payments/${id}/simulate`, post({ result })).then((r) => r.payment),
};
