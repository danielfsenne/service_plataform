import 'dotenv/config';
import { z } from 'zod';

const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3333),
    DATABASE_URL: z.string().min(1),
    FRONTEND_URL: z.string().url().default('http://localhost:5173'),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    STATIC_DIR: z.preprocess(emptyToUndefined, z.string().optional()),
    PAYMENT_GATEWAY: z.enum(['mock', 'pagsmile']).default('mock'),
    PAGSMILE_BASE_URL: z.string().url().default('https://gateway-test.pagsmile.com'),
    PAGSMILE_APP_ID: z.preprocess(emptyToUndefined, z.string().optional()),
    PAGSMILE_SECURITY_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    PAGSMILE_NOTIFY_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  })
  .superRefine((env, ctx) => {
    if (env.PAYMENT_GATEWAY !== 'pagsmile') return;
    for (const key of ['PAGSMILE_APP_ID', 'PAGSMILE_SECURITY_KEY', 'PAGSMILE_NOTIFY_URL'] as const) {
      if (!env[key]) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'obrigatória com PAYMENT_GATEWAY=pagsmile' });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Falha na inicialização, e não no meio de um pagamento, se a configuração estiver errada. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `- ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuração inválida:\n${problems}`);
  }
  return result.data;
}
