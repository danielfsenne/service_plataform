import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError, type Order, type Payment, type PaymentStatus } from '../api/client';
import { Loading, LoadError } from '../components/Feedback';
import { PixPayment } from '../components/PixPayment';
import { SimulatorPanel } from '../components/SimulatorPanel';
import { useAuth } from '../lib/auth';
import { formatPrice } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import { useTitle } from '../lib/useTitle';

const POLL_INTERVAL_MS = 3000;

type View = { tone: 'waiting' | 'success' | 'neutral' | 'error'; title: string; text: string };

const VIEWS: Record<PaymentStatus | 'NONE', View> = {
  NONE: { tone: 'neutral', title: 'Pagamento não iniciado', text: 'Seu pedido foi salvo. Gere o PIX para continuar.' },
  CREATED: { tone: 'waiting', title: 'Gerando seu PIX', text: 'Isso leva só alguns segundos.' },
  PENDING: {
    tone: 'waiting',
    title: 'Aguardando pagamento',
    text: 'Pague pelo aplicativo do seu banco. Esta página se atualiza sozinha.',
  },
  SUCCEEDED: { tone: 'success', title: 'Pagamento confirmado', text: 'Seu pedido foi pago e já pode ser iniciado.' },
  FAILED: { tone: 'error', title: 'O pagamento falhou', text: 'O pagamento não foi concluído. Você pode tentar de novo.' },
  CANCELED: { tone: 'neutral', title: 'Pagamento cancelado', text: 'Se ainda quiser o serviço, gere um novo PIX.' },
  EXPIRED: { tone: 'neutral', title: 'O PIX expirou', text: 'O prazo para pagar terminou. Gere um novo código.' },
  REFUNDED: { tone: 'neutral', title: 'Pagamento reembolsado', text: 'O valor deste pedido foi devolvido.' },
};

const isActive = (payment: Payment | null) => payment?.status === 'CREATED' || payment?.status === 'PENDING';

export function OrderPage() {
  useTitle('Seu pedido');
  const { id = '' } = useParams();
  const { data: order, error, reload } = useFetch(
    useCallback((signal: AbortSignal) => api.getOrder(id, signal), [id]),
  );

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!order) return <Loading label="Carregando pedido…" />;
  return <OrderDetails key={order.id} order={order} />;
}

function OrderDetails({ order }: { order: Order }) {
  const { user } = useAuth();
  const [payment, setPayment] = useState(order.payment);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [offline, setOffline] = useState(false);

  const paymentId = payment?.id;
  const active = isActive(payment);

  useEffect(() => {
    if (!paymentId || !active) return;
    let stopped = false;
    let timer: number;
    // Agenda a próxima consulta só depois da resposta, para não acumular requisições.
    const poll = async () => {
      try {
        const latest = await api.getPayment(paymentId);
        if (stopped) return;
        setPayment(latest);
        setOffline(false);
      } catch {
        if (stopped) return;
        setOffline(true);
      }
      timer = window.setTimeout(poll, POLL_INTERVAL_MS);
    };
    void poll();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [paymentId, active]);

  async function run(action: () => Promise<Payment>) {
    setBusy(true);
    setActionError('');
    try {
      setPayment(await action());
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Algo deu errado. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  const view = VIEWS[payment?.status ?? 'NONE'];
  const canRetry = !payment || ['FAILED', 'CANCELED', 'EXPIRED'].includes(payment.status);

  return (
    <div className="split">
      <div>
        <div className={`status status-${view.tone}`} role="status">
          <h1>{view.title}</h1>
          <p>{view.text}</p>
        </div>
        {offline && active && (
          <p className="notice notice-error" role="alert">
            Estamos sem conexão com o servidor. Continuamos tentando atualizar o status.
          </p>
        )}
        {payment?.status === 'PENDING' && <PixPayment payment={payment} />}
        {actionError && (
          <p className="notice notice-error" role="alert">
            {actionError}
          </p>
        )}
        {canRetry && (
          <button className="button" disabled={busy} onClick={() => run(() => api.startPayment(order.id))}>
            {busy ? 'Gerando PIX…' : payment ? 'Tentar novamente' : 'Gerar PIX'}
          </button>
        )}
        {payment?.status === 'SUCCEEDED' && (
          <Link className="button" to="/">
            Ver outros serviços
          </Link>
        )}
        {payment?.gateway === 'mock' && payment.status === 'PENDING' && (
          <SimulatorPanel busy={busy} onSimulate={(result) => run(() => api.simulatePayment(payment.id, result))} />
        )}
      </div>
      <aside className="panel" aria-label="Resumo do pedido">
        <h2>{order.serviceName}</h2>
        <dl>
          <dt>Pedido</dt>
          <dd>{order.id.slice(0, 8).toUpperCase()}</dd>
          <dt>Cliente</dt>
          <dd>{order.customer.name}</dd>
          <dt>E-mail</dt>
          <dd>{order.customer.email}</dd>
          <dt>CPF</dt>
          <dd>{order.customer.cpf}</dd>
        </dl>
        <p className="total">
          <span>Total</span> <strong>{formatPrice(order.amountCents)}</strong>
        </p>
        <p className="hint">
          {user ? <Link to="/pedidos">Ver meus pedidos</Link> : 'Guarde o endereço desta página para voltar ao pedido.'}
        </p>
      </aside>
    </div>
  );
}
