import { z } from 'zod';
import { onlyDigits } from './format';

// Evita o uso de eval pelo Zod, bloqueado pela política de segurança (CSP) do nginx.
z.config({ jitless: true });

function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;
  return [9, 10].every((length) => {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += Number(cpf[i]) * (length + 1 - i);
    return ((sum * 10) % 11) % 10 === Number(cpf[length]);
  });
}

// Valida cedo para ajudar quem preenche. A validação que vale é a do backend.
export const checkoutSchema = z.object({
  name: z.string().trim().min(3, 'Informe seu nome completo.').max(100, 'Use até 100 caracteres.'),
  email: z.string().trim().email('Informe um e-mail válido.').max(150, 'Use até 150 caracteres.'),
  phone: z.string().refine((v) => /^\d{10,11}$/.test(onlyDigits(v)), 'Informe um telefone com DDD.'),
  cpf: z.string().refine(isValidCpf, 'Informe um CPF válido.'),
  briefing: z
    .string()
    .trim()
    .min(10, 'Conte um pouco mais (mínimo de 10 caracteres).')
    .max(1000, 'Use até 1000 caracteres.'),
});

export type CheckoutForm = z.infer<typeof checkoutSchema>;
