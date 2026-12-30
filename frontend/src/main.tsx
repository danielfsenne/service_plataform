import '@fontsource-variable/bricolage-grotesque';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { ApiError } from './api/client';
import { LoadError } from './components/Feedback';
import { Layout } from './components/Layout';
import { CheckoutPage } from './pages/CheckoutPage';
import { HomePage } from './pages/HomePage';
import { OrderPage } from './pages/OrderPage';
import { ServicePage } from './pages/ServicePage';
import './styles/global.css';

const notFound = new ApiError(404, 'O endereço pode ter mudado ou estar incompleto.');

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/servicos/:slug', element: <ServicePage /> },
      { path: '/checkout/:slug', element: <CheckoutPage /> },
      { path: '/pedidos/:id', element: <OrderPage /> },
      { path: '*', element: <LoadError error={notFound} onRetry={() => undefined} /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
