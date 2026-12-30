import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { Loading, LoadError } from '../components/Feedback';
import { formatPrice } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import { useTitle } from '../lib/useTitle';

export function ServicePage() {
  const { slug = '' } = useParams();
  const { data: service, error, reload } = useFetch(
    useCallback((signal: AbortSignal) => api.getService(slug, signal), [slug]),
  );
  useTitle(service?.name);

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!service) return <Loading label="Carregando serviço…" />;

  return (
    <article className="split">
      <div>
        <h1>{service.name}</h1>
        <p className="lead">{service.description}</p>
        <h2>O que está incluído</h2>
        <ul className="checklist">
          {service.includes.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <aside className="panel">
        <p className="price">{formatPrice(service.priceCents)}</p>
        <p>Entrega em até {service.deliveryDays} dias após a confirmação do pagamento.</p>
        <Link className="button" to={`/checkout/${service.slug}`}>
          Contratar
        </Link>
      </aside>
    </article>
  );
}
