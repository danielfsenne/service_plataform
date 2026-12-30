import type { PaymentStatus } from '../api/client';

const RESULTS: [PaymentStatus, string][] = [
  ['SUCCEEDED', 'Aprovar'],
  ['FAILED', 'Recusar'],
  ['CANCELED', 'Cancelar'],
  ['EXPIRED', 'Expirar'],
];

/** Aparece somente quando a API informa que o pagamento é do gateway simulado. */
export function SimulatorPanel({ busy, onSimulate }: { busy: boolean; onSimulate: (r: PaymentStatus) => void }) {
  return (
    <section className="simulator" aria-labelledby="simulador-titulo">
      <h2 id="simulador-titulo">Ambiente de simulação</h2>
      <p>Este PIX não é real e nenhum banco o aceita. Escolha como o gateway deve responder:</p>
      <div className="button-row">
        {RESULTS.map(([result, label]) => (
          <button key={result} className="button button-outline" disabled={busy} onClick={() => onSimulate(result)}>
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
