import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { z } from 'zod';
import { api, ApiError } from '../api/client';
import { Field } from '../components/Field';
import { useAuth } from '../lib/auth';
import { useTitle } from '../lib/useTitle';

const email = z.string().trim().email('Informe um e-mail válido.');
const loginSchema = z.object({ name: z.string(), email, password: z.string().min(1, 'Informe sua senha.') });
const registerSchema = z.object({
  name: z.string().trim().min(3, 'Informe seu nome completo.').max(100, 'Use até 100 caracteres.'),
  email,
  password: z.string().min(8, 'Use pelo menos 8 caracteres.').max(128, 'Use até 128 caracteres.'),
});

type AccountForm = z.infer<typeof registerSchema>;

export function AccountPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register';
  const title = isRegister ? 'Criar conta' : 'Entrar';
  useTitle(title);
  const { user, setUser } = useAuth();
  const { state } = useLocation();
  const [submitError, setSubmitError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AccountForm>({
    resolver: zodResolver(isRegister ? registerSchema : loginSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  // Volta para a página que pediu o login, como o checkout.
  if (user) return <Navigate to={(state as { from?: string } | null)?.from ?? '/'} replace />;

  async function onSubmit({ name, ...credentials }: AccountForm) {
    setSubmitError('');
    try {
      setUser(await (isRegister ? api.register({ name, ...credentials }) : api.login(credentials)));
    } catch (err) {
      const fields = err instanceof ApiError ? Object.entries(err.fields) : [];
      for (const [field, message] of fields) setError(field as keyof AccountForm, { message });
      if (fields.length === 0) setSubmitError(err instanceof ApiError ? err.message : 'Algo deu errado.');
    }
  }

  return (
    <form className="narrow" onSubmit={handleSubmit(onSubmit)} noValidate>
      <h1>{title}</h1>
      {isRegister && (
        <Field id="name" label="Nome completo" error={errors.name?.message}>
          <input autoComplete="name" {...register('name')} />
        </Field>
      )}
      <Field id="email" label="E-mail" error={errors.email?.message}>
        <input type="email" autoComplete="email" {...register('email')} />
      </Field>
      <Field
        id="password"
        label="Senha"
        hint={isRegister ? 'Pelo menos 8 caracteres.' : undefined}
        error={errors.password?.message}
      >
        <input
          type="password"
          autoComplete={isRegister ? 'new-password' : 'current-password'}
          {...register('password')}
        />
      </Field>
      {submitError && (
        <p className="notice notice-error" role="alert">
          {submitError}
        </p>
      )}
      <button className="button" disabled={isSubmitting}>
        {isSubmitting ? 'Aguarde…' : title}
      </button>
      <p style={{ marginTop: '1.5rem' }}>
        {isRegister ? 'Já tem conta? ' : 'Ainda não tem conta? '}
        <Link to={isRegister ? '/entrar' : '/cadastro'} state={state}>
          {isRegister ? 'Entrar' : 'Criar conta'}
        </Link>
      </p>
    </form>
  );
}
