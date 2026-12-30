import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import type { Payment } from '../api/client';

export function PixPayment({ payment }: { payment: Payment }) {
  const [copyMessage, setCopyMessage] = useState('');
  const code = payment.qrCode ?? '';

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyMessage('Código copiado.');
    } catch {
      setCopyMessage('Não foi possível copiar. Selecione o código e copie manualmente.');
    }
  }

  return (
    <div className="pix">
      <QRCodeSVG value={code} size={208} marginSize={3} title="QR code do PIX" />
      <div>
        <label htmlFor="pix-code">PIX copia e cola</label>
        <input id="pix-code" readOnly value={code} onFocus={(e) => e.target.select()} />
        <button className="button" onClick={copy}>
          Copiar código
        </button>
        <p role="status" className="hint">
          {copyMessage}
        </p>
        {payment.expiresAt && (
          <p>
            Válido até as{' '}
            {new Date(payment.expiresAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.
          </p>
        )}
      </div>
    </div>
  );
}
