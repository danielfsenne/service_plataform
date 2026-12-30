import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api/client';
import { Loading, LoadError } from '../components/Feedback';
import { formatPrice } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import { useTitle } from '../lib/useTitle';

export function HomePage() {
  useTitle();
  const { data: services, error, reload } = useFetch(api.listServices);
  const { hash, key } = useLocation();

  useEffect(() => {
    if (hash === '#servicos') document.getElementById('servicos')?.scrollIntoView();
  }, [hash, key, services]);

  return (
    <>
      <section className="hero">
        <h1>Seu negócio bem apresentado na internet.</h1>
        <p>Escolha o serviço, conte o que precisa e pague por PIX. O preço e o prazo são os que estão aqui.</p>
      </section>
      <section id="servicos" aria-labelledby="servicos-titulo">
        <h2 id="servicos-titulo">Serviços</h2>
        {error && <LoadError error={error} onRetry={reload} heading="h2" />}
        {!error && !services && <Loading label="Carregando serviços…" />}
        {services?.length === 0 && <p>Nenhum serviço disponível no momento.</p>}
        <ul className="cards">
          {services?.map((service) => (
            <li key={service.slug} className="card">
              <h3>
                <Link to={`/servicos/${service.slug}`}>{service.name}</Link>
              </h3>
              <p>{service.summary}</p>
              <p className="card-footer">
                <strong>{formatPrice(service.priceCents)}</strong>
                <span>em até {service.deliveryDays} dias</span>
              </p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
