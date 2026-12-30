import { Link } from 'react-router-dom';
import type { ApiError } from '../api/client';

export function Loading({ label }: { label: string }) {
  return (
    <div className="feedback" role="status">
      <span className="spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

interface LoadErrorProps {
  error: ApiError;
  onRetry: () => void;
  /** Use h2 quando a página já tiver um título principal. */
  heading?: 'h1' | 'h2';
}

export function LoadError({ error, onRetry, heading: Heading = 'h1' }: LoadErrorProps) {
  return (
    <div className="feedback" role="alert">
      <Heading>{error.status === 404 ? 'Não encontramos esta página' : 'Não foi possível carregar'}</Heading>
      <p>{error.message}</p>
      {error.status === 404 ? (
        <Link className="button" to="/">
          Ver serviços
        </Link>
      ) : (
        <button className="button" onClick={onRetry}>
          Tentar novamente
        </button>
      )}
    </div>
  );
}
