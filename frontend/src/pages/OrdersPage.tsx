import { useCallback } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { api, type Order } from '../api/client';
import { Loading, LoadError } from '../components/Feedback';
import { useAuth } from '../lib/auth';
import { formatPrice } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import { useTitle } from '../lib/useTitle';

const STATUS_LABELS: Record<Order['status'], string> = {
  PENDING: 'Não pago',
  PAID: 'Pago',
  REFUNDED: 'Reembolsado',
};

export function OrdersPage() {
  useTitle('Meus pedidos');
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Carregando…" />;
  if (!user) return <Navigate to="/entrar" state={{ from: '/pedidos' }} replace />;
  return <OrderHistory />;
}

function OrderHistory() {
  // Filtros e página ficam na URL: recarregar, voltar e compartilhar funcionam.
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const { data, error, reload } = useFetch(
    useCallback((signal: AbortSignal) => api.listOrders(new URLSearchParams(query), signal), [query]),
  );
  const { data: services } = useFetch(api.listServices);

  function update(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    // Mudar um filtro volta para a primeira página.
    if (name !== 'page') next.delete('page');
    setParams(next);
  }

  const pagination = data?.pagination;
  const filtered = params.has('status') || params.has('service');

  return (
    <>
      <h1>Meus pedidos</h1>
      <div className="field-row filters">
        <div className="field">
          <label htmlFor="status">Status</label>
          <select id="status" value={params.get('status') ?? ''} onChange={(e) => update('status', e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="service">Serviço</label>
          <select id="service" value={params.get('service') ?? ''} onChange={(e) => update('service', e.target.value)}>
            <option value="">Todos</option>
            {services?.map((service) => (
              <option key={service.slug} value={service.slug}>
                {service.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <LoadError error={error} onRetry={reload} heading="h2" />}
      {!error && !data && <Loading label="Carregando pedidos…" />}
      {data && data.orders.length === 0 && (
        <div className="feedback" role="status">
          <p>{filtered || params.has('page') ? 'Nenhum pedido encontrado aqui.' : 'Você ainda não fez pedidos.'}</p>
          {filtered || params.has('page') ? (
            <button className="button" onClick={() => setParams({})}>
              Ver todos os pedidos
            </button>
          ) : (
            <Link className="button" to="/#servicos">
              Ver serviços
            </Link>
          )}
        </div>
      )}
      {data && data.orders.length > 0 && (
        <ul className="order-list">
          {data.orders.map((order) => (
            <li key={order.id}>
              <Link to={`/pedidos/${order.id}`}>
                <strong>{order.serviceName}</strong>
                <strong>{formatPrice(order.amountCents)}</strong>
                <small>
                  {new Date(order.createdAt).toLocaleDateString('pt-BR')}, pedido {order.id.slice(0, 8).toUpperCase()}
                </small>
                <span className={`badge badge-${order.status}`}>{STATUS_LABELS[order.status]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pagination && pagination.totalPages > 1 && data.orders.length > 0 && (
        <nav className="pagination" aria-label="Páginas do histórico">
          <button
            className="button button-outline"
            disabled={pagination.page <= 1}
            onClick={() => update('page', String(pagination.page - 1))}
          >
            Anterior
          </button>
          <span role="status">
            Página {pagination.page} de {pagination.totalPages} ({pagination.total} pedidos)
          </span>
          <button
            className="button button-outline"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => update('page', String(pagination.page + 1))}
          >
            Próxima
          </button>
        </nav>
      )}
    </>
  );
}
