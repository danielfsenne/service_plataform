import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../api/client';

interface State<T> {
  data: T | null;
  error: ApiError | null;
}

/** Busca dados ao montar e quando `load` muda. Envolva `load` em useCallback. */
export function useFetch<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<State<T>>({ data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ data: null, error: null });
    load(controller.signal).then(
      (data) => !controller.signal.aborted && setState({ data, error: null }),
      (err) => {
        if (controller.signal.aborted) return;
        setState({ data: null, error: err instanceof ApiError ? err : new ApiError(0, 'Algo deu errado.') });
      },
    );
    return () => controller.abort();
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, reload };
}
