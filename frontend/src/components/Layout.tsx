import { useEffect } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';

export function Layout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, loading, logout } = useAuth();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  async function handleLogout() {
    // Se a rede falhar, a sessão continua válida e a pessoa segue vendo o botão Sair.
    if (await logout()) navigate('/');
  }

  return (
    <>
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="site-header">
        <div className="container">
          <Link to="/" className="brand">
            Ateliê Digital
          </Link>
          <nav aria-label="Principal">
            <Link to="/#servicos">Serviços</Link>
            {!loading && !user && <Link to="/entrar">Entrar</Link>}
            {user && <Link to="/pedidos">Meus pedidos</Link>}
            {user && (
              <button className="link-button" onClick={handleLogout}>
                Sair
              </button>
            )}
          </nav>
        </div>
      </header>
      <main id="conteudo" className="container">
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container">Projeto de demonstração. Nenhum serviço é vendido de verdade. Use dados fictícios.</div>
      </footer>
    </>
  );
}
