import { useMemo } from 'react';
import { Landmark, CalendarRange } from 'lucide-react';
import { formatCurrency, formatDate } from '../utils/format';
import { monthEndForecast } from '../utils/accounts';

// Quanto há nas contas hoje e quanto deve sobrar no fim do mês, com o que já está lançado.
// `onVerContas` (opcional) mostra o link para a aba de contas — usado no Painel.
export default function AccountsSummary({ accounts, transactions, transfers, cards, onVerContas }) {
  const f = useMemo(
    () => monthEndForecast(accounts, transactions, transfers, cards),
    [accounts, transactions, transfers, cards]
  );

  if (accounts.length === 0) return null;

  const linha = (rotulo, valor, sinal, cor) => (
    <div className="flex justify-between gap-4 text-sm">
      <span className="text-slate-500">{rotulo}</span>
      <span className={`font-medium whitespace-nowrap ${cor}`}>{sinal}{formatCurrency(valor)}</span>
    </div>
  );

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-6">
      <div>
        <p className="text-sm text-slate-500 flex items-center gap-2 mb-1">
          <Landmark size={16} className="text-sky-600" /> Saldo nas contas hoje
        </p>
        <p className={`text-3xl font-bold ${f.saldoHoje < 0 ? 'text-red-600' : 'text-slate-800'}`}>{formatCurrency(f.saldoHoje)}</p>
        {onVerContas && (
          <button onClick={onVerContas} className="text-xs font-medium text-sky-600 hover:text-sky-700 mt-2">
            Ver contas →
          </button>
        )}
      </div>

      <div className="md:border-l md:border-slate-100 md:pl-6 flex flex-col gap-1.5 justify-center">
        {linha('A receber até o fim do mês', f.aReceber, '+ ', 'text-emerald-600')}
        {linha('Contas a pagar', f.aPagar, '− ', 'text-red-600')}
        {linha('Faturas de cartão', f.faturas, '− ', 'text-violet-600')}
      </div>

      <div className="md:border-l md:border-slate-100 md:pl-6">
        <p className="text-sm text-slate-500 flex items-center gap-2 mb-1">
          <CalendarRange size={16} className="text-slate-400" /> Previsto para {formatDate(f.fimDoMes)}
        </p>
        <p className={`text-3xl font-bold ${f.previsto < 0 ? 'text-red-600' : 'text-emerald-600'}`}>{formatCurrency(f.previsto)}</p>
        <p className="text-[11px] text-slate-400 mt-1">Considera só o que já está lançado.</p>
      </div>
    </div>
  );
}
