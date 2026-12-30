import { createHmac, timingSafeEqual } from 'node:crypto';
import { InvalidWebhookError } from './PaymentGateway.js';

const hmac = (rawBody: Buffer, secret: string) => createHmac('sha256', secret).update(rawBody).digest();

/** Formato do header Pagsmile-Signature: "t=<unix>,v2=<HMAC-SHA256 do corpo em hexadecimal>". */
export function signWebhook(rawBody: Buffer, secret: string, now = Date.now()): string {
  return `t=${Math.floor(now / 1000)},v2=${hmac(rawBody, secret).toString('hex')}`;
}

/**
 * O HMAC usa os bytes recebidos, porque reserializar o JSON mudaria a assinatura.
 * O "t" não faz parte do conteúdo assinado, então rejeitar por idade não daria proteção real.
 * Contra repetição, o processamento é idempotente e reconsulta o gateway.
 */
export function verifySignature(rawBody: Buffer, header: string | undefined, secret: string): void {
  const received = header
    ?.split(',')
    .map((part) => part.trim())
    .find((part) => part.startsWith('v2='))
    ?.slice(3);
  if (!received || !/^[0-9a-f]{64}$/i.test(received)) {
    throw new InvalidWebhookError('assinatura ausente ou malformada');
  }
  if (!timingSafeEqual(Buffer.from(received, 'hex'), hmac(rawBody, secret))) {
    throw new InvalidWebhookError('assinatura não confere');
  }
}
