import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, type User } from '../api/client';

interface Auth {
  user: User | null;
  loading: boolean;
  setUser: (user: User | null) => void;
  /** Devolve false se não foi possível encerrar a sessão. */
  logout: () => Promise<boolean>;
}

const AuthContext = createContext<Auth>({
  user: null,
  loading: false,
  setUser: () => undefined,
  logout: async () => false,
});

export const useAuth = () => useContext(AuthContext);

/** A sessão fica em um cookie httpOnly; aqui guardamos só nome e e-mail para a tela. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .me()
      .then(setUser, () => undefined)
      .finally(() => setLoading(false));
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      return false;
    }
    setUser(null);
    return true;
  }, []);

  const value = useMemo(() => ({ user, loading, setUser, logout }), [user, loading, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
