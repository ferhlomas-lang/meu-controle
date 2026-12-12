import { useMemo, useState } from 'react';
import { TrendingUp, AlertTriangle } from 'lucide-react';
import { CARD_COLORS } from '../constants';
import { formatCurrency, formatDate, formatMonthYear, MONTH_NAMES_SHORT } from '../utils/format';
import { forecastByDueMonth } from '../utils/forecast';

const MESES = 6;

export default function InvoiceForecast({ transactions, cards }) {
  const [mesAberto, setMesAberto] = useState(null);

  const meses = useMemo(
    () => forecastByDueMonth(transactions, cards, MESES),
    [transactions, cards]
  );

  const total = meses.reduce((acc, m) => acc + m.total, 0);
  const maior = Math.max(...meses.map(m => m.total), 1);
  const temAtraso = meses.some(m => m.itens.some(i => i.atrasada));

  const corDoCartao = (id) => CARD_COLORS.find(c => c.id === id) || CARD_COLORS[0];

  if (cards.length === 0) return null;

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-1">
        <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <TrendingUp size={20} className="text-violet-500" />
          Faturas dos Próximos Meses
        </h3>
        <p className="text-sm text-slate-500">
          Total já comprometido: <strong className="text-slate-800">{formatCurrency(total)}</strong>
        </p>
      </div>
      <p className="text-xs text-slate-400 mb-6">
        Só o que já está lançado — parcelas e assinaturas registradas. Agrupado pelo mês em
        que a fatura vence, que é quando o dinheiro sai.
      </p>

      {total === 0 ? (
        <div className="py-8 text-center text-slate-400 italic text-sm">
          Nenhuma fatura em aberto nos próximos {MESES} meses. 🎉
        </div>
      ) : (
        <>
          <div className="flex items-end justify-between gap-2 sm:gap-3 h-44 mb-2">
            {meses.map(mes => {
              const altura = (mes.total / maior) * 100;
              const aberto = mesAberto === mes.ym;
              const temAtrasoNoMes = mes.itens.some(i => i.atrasada);
              const indiceMes = Number(mes.ym.slice(5, 7)) - 1;
              return (
                <button
                  key={mes.ym}
                  type="button"
                  onClick={() => setMesAberto(aberto ? null : mes.ym)}
                  disabled={mes.total === 0}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-2 group disabled:cursor-default rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500"
                  title={mes.total > 0 ? 'Ver as faturas deste mês' : 'Nada a pagar neste mês'}
                >
                  <span className={`text-[11px] font-bold tabular-nums transition-colors ${aberto ? 'text-violet-700' : 'text-slate-500 group-hover:text-slate-700'}`}>
                    {mes.total > 0 ? formatCurrency(mes.total).replace('R$', '').trim() : '—'}
                  </span>
                  <div
                    className={`w-full rounded-t-md transition-all duration-500 ${
                      temAtrasoNoMes ? 'bg-red-400'
                        : aberto ? 'bg-violet-600'
                        : 'bg-violet-300 group-hover:bg-violet-400'
                    }`}
                    style={{ height: `${Math.max(altura, mes.total > 0 ? 3 : 0)}%` }}
                  />
                  <span className={`text-xs font-medium ${aberto ? 'text-violet-700' : 'text-slate-500'}`}>
                    {MONTH_NAMES_SHORT[indiceMes]}
                  </span>
                </button>
              );
            })}
          </div>

          {temAtraso && (
            <p className="flex items-center gap-1.5 text-xs text-red-600 mb-3">
              <AlertTriangle size={13} />
              As barras em vermelho incluem fatura vencida e ainda não paga.
            </p>
          )}

          {mesAberto && (
            <div className="mt-4 pt-4 border-t border-slate-100">
              <p className="text-sm font-medium text-slate-600 mb-3">
                Vencimentos em {formatMonthYear(mesAberto)}
              </p>
              <div className="space-y-2">
                {meses.find(m => m.ym === mesAberto)?.itens.map(item => (
                  <div
                    key={`${item.card.id}-${item.invoiceYM}`}
                    className="flex items-center justify-between gap-3 bg-slate-50/70 rounded-xl px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                        style={{ background: corDoCartao(item.card.color).from }}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-700 truncate">
                          {item.card.name}
                          <span className="text-slate-400 font-normal"> · fatura de {formatMonthYear(item.invoiceYM)}</span>
                        </p>
                        <p className={`text-[11px] ${item.atrasada ? 'text-red-600 font-medium' : 'text-slate-400'}`}>
                          {item.atrasada ? `Venceu em ${formatDate(item.dueDate)}` : `Vence em ${formatDate(item.dueDate)}`}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-slate-800 whitespace-nowrap">
                      {formatCurrency(item.valor)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!mesAberto && (
            <p className="text-xs text-slate-400 text-center mt-3 print:hidden">
              Clique numa barra para ver de quais cartões é cada mês.
            </p>
          )}
        </>
      )}
    </div>
  );
}
