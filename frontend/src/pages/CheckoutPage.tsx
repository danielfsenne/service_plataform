import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { Field } from '../components/Field';
import { Loading, LoadError } from '../components/Feedback';
import { useAuth } from '../lib/auth';
import { checkoutSchema, type CheckoutForm } from '../lib/checkoutSchema';
import { formatCpf, formatPhone, formatPrice } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import { useTitle } from '../lib/useTitle';
import { uuid } from '../lib/uuid';

export function CheckoutPage() {
  useTitle('Checkout');
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { data: service, error, reload } = useFetch(
    useCallback((signal: AbortSignal) => api.getService(slug, signal), [slug]),
  );
  const [submitError, setSubmitError] = useState('');
  const lastSubmit = useRef({ content: '', key: '' });
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutForm>({ resolver: zodResolver(checkoutSchema) });

  // Completa com os dados da conta sem apagar o que já foi digitado.
  useEffect(() => {
    if (!user) return;
    if (!getValues('name')) setValue('name', user.name);
    if (!getValues('email')) setValue('email', user.email);
  }, [user, service, getValues, setValue]);

  /** Reenviar os mesmos dados usa a mesma chave, para não duplicar o pedido. */
  function idempotencyKeyFor(content: string) {
    if (lastSubmit.current.content !== content) lastSubmit.current = { content, key: uuid() };
    return lastSubmit.current.key;
  }

  async function onSubmit({ briefing, ...customer }: CheckoutForm) {
    setSubmitError('');
    const input = { serviceSlug: slug, customer, briefing };
    try {
      const order = await api.createOrder(input, idempotencyKeyFor(JSON.stringify(input)));
      // Se o PIX falhar, o pedido já existe: a próxima tela permite tentar de novo.
      await api.startPayment(order.id).catch(() => undefined);
      navigate(`/pedidos/${order.id}`, { replace: true });
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Algo deu errado. Tente novamente.');
      if (!(err instanceof ApiError)) return;
      for (const [path, message] of Object.entries(err.fields)) {
        const name = path.replace('customer.', '');
        if (name in checkoutSchema.shape) setError(name as keyof CheckoutForm, { message });
      }
    }
  }

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!service) return <Loading label="Carregando checkout…" />;

  return (
    <div className="split">
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <h1>Finalizar contratação</h1>
        {!user && (
          <p>
            <Link to="/entrar" state={{ from: pathname }}>
              Entre na sua conta
            </Link>{' '}
            para guardar este pedido no histórico, ou continue sem conta.
          </p>
        )}
        <Field id="name" label="Nome completo" error={errors.name?.message}>
          <input autoComplete="name" {...register('name')} />
        </Field>
        <Field id="email" label="E-mail" error={errors.email?.message}>
          <input type="email" autoComplete="email" {...register('email')} />
        </Field>
        <div className="field-row">
          <Field id="phone" label="Telefone com DDD" error={errors.phone?.message}>
            <input type="tel" autoComplete="tel-national" {...register('phone', { onChange: (e) => (e.target.value = formatPhone(e.target.value)) })} />
          </Field>
          <Field id="cpf" label="CPF" error={errors.cpf?.message}>
            <input inputMode="numeric" autoComplete="off" {...register('cpf', { onChange: (e) => (e.target.value = formatCpf(e.target.value)) })} />
          </Field>
        </div>
        <Field
          id="briefing"
          label="O que você precisa?"
          hint="Fale do seu negócio e do que espera do serviço."
          error={errors.briefing?.message}
        >
          <textarea rows={5} {...register('briefing')} />
        </Field>
        {submitError && (
          <p className="notice notice-error" role="alert">
            {submitError}
          </p>
        )}
        <button className="button" disabled={isSubmitting}>
          {isSubmitting ? 'Gerando PIX…' : `Pagar ${formatPrice(service.priceCents)} com PIX`}
        </button>
      </form>
      <aside className="panel" aria-label="Resumo do pedido">
        <h2>{service.name}</h2>
        <p>{service.summary}</p>
        <p>Entrega em até {service.deliveryDays} dias.</p>
        <p className="total">
          <span>Total</span> <strong>{formatPrice(service.priceCents)}</strong>
        </p>
      </aside>
    </div>
  );
}
