import { useMemo } from 'react';
import { Gauge, AlertTriangle } from 'lucide-react';
import { formatCurrency } from '../utils/format';
import { creditSummary } from '../utils/forecast';

// Quanto do limite conjunto de todos os cartões está em uso.
// Um cartão folgado esconde outro estourado — este número mostra a situação real.
export default function CreditSummary({ transactions, cards }) {
  const resumo = useMemo(() => creditSummary(transactions, cards), [transactions, cards]);

  if (cards.length === 0) return null;

  const pct = resumo.percentual;
  const faixa =
    pct === null ? 'neutro'
      : pct >= 90 ? 'critico'
      : pct >= 70 ? 'atencao'
      : 'ok';

  const cores = {
    ok:      { barra: 'bg-emerald-500', texto: 'text-emerald-600' },
    atencao: { barra: 'bg-amber-500',   texto: 'text-amber-600' },
    critico: { barra: 'bg-red-500',     texto: 'text-red-600' },
    neutro:  { barra: 'bg-slate-400',   texto: 'text-slate-600' }
  }[faixa];

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
        <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Gauge size={20} className="text-violet-500" />
          Limite Total
        </h3>
        {pct !== null && (
          <p className={`text-sm font-bold ${cores.texto}`}>
            {pct.toFixed(0)}% comprometido
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-slate-100 border border-slate-100 rounded-xl overflow-hidden mb-5">
        <div className="bg-white px-4 py-3">
          <p className="text-xs text-slate-400 mb-0.5">Em uso</p>
          <p className={`text-lg font-bold tabular-nums ${cores.texto}`}>{formatCurrency(resumo.comprometido)}</p>
        </div>
        <div className="bg-white px-4 py-3">
          <p className="text-xs text-slate-400 mb-0.5">Disponível</p>
          <p className="text-lg font-bold text-slate-800 tabular-nums">
            {resumo.temLimite ? formatCurrency(resumo.disponivel) : '—'}
          </p>
        </div>
        <div className="bg-white px-4 py-3">
          <p className="text-xs text-slate-400 mb-0.5">Limite somado</p>
          <p className="text-lg font-bold text-slate-800 tabular-nums">
            {resumo.temLimite ? formatCurrency(resumo.limiteTotal) : '—'}
          </p>
        </div>
      </div>

      {resumo.temLimite && (
        <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${cores.barra}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      <div className="mt-3 space-y-1">
        {resumo.cartoesEstourados > 0 && (
          <p className="flex items-center gap-1.5 text-xs text-red-600 font-medium">
            <AlertTriangle size={13} />
            {resumo.cartoesEstourados === 1
              ? '1 cartão está acima do próprio limite.'
              : `${resumo.cartoesEstourados} cartões estão acima do próprio limite.`}
          </p>
        )}
        {resumo.cartoesSemLimite > 0 && (
          <p className="text-xs text-slate-400">
            {resumo.cartoesSemLimite === 1
              ? '1 cartão está sem limite cadastrado e não entra nesta conta.'
              : `${resumo.cartoesSemLimite} cartões estão sem limite cadastrado e não entram nesta conta.`}
          </p>
        )}
      </div>
    </div>
  );
}
