import { useEffect } from 'react';

export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} | Ateliê Digital` : 'Ateliê Digital';
  }, [title]);
}
