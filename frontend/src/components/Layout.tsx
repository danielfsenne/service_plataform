import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';

export function Layout() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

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
          <Link to="/#servicos">Serviços</Link>
        </div>
      </header>
      <main id="conteudo" className="container">
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container">Projeto de demonstração. Nenhum serviço é vendido de verdade.</div>
      </footer>
    </>
  );
}
