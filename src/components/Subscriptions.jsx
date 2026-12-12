import { useMemo, useState } from 'react';
import { Repeat, ChevronDown } from 'lucide-react';
import { CARD_COLORS } from '../constants';
import { formatCurrency, formatMonthYear } from '../utils/format';
import { detectSubscriptions } from '../utils/subscriptions';

export default function Subscriptions({ transactions, cards }) {
  const [mostrarInativas, setMostrarInativas] = useState(false);

  const resumo = useMemo(() => detectSubscriptions(transactions), [transactions]);
  const cardById = useMemo(() => Object.fromEntries(cards.map(c => [c.id, c])), [cards]);
  const corDoCartao = (id) => CARD_COLORS.find(c => c.id === id) || CARD_COLORS[0];

  if (cards.length === 0) return null;

  const visiveis = resumo.itens.filter(i => i.ativa || mostrarInativas);

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-1">
        <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Repeat size={20} className="text-violet-500" />
          Cobranças Recorrentes
        </h3>
        {resumo.ativas > 0 && (
          <p className="text-sm text-slate-500">
            <strong className="text-slate-800">{formatCurrency(resumo.totalMensal)}</strong> por mês
            <span className="text-slate-400"> · {formatCurrency(resumo.totalAnual)} por ano</span>
          </p>
        )}
      </div>
      <p className="text-xs text-slate-400 mb-5">
        Cobranças que se repetem nas suas faturas. Parcelamentos não entram aqui.
      </p>

      {visiveis.length === 0 ? (
        <div className="py-8 text-center text-slate-400 text-sm">
          <Repeat size={32} className="mx-auto mb-3 opacity-30" />
          <p>Nenhuma cobrança recorrente identificada ainda.</p>
          <p className="text-xs mt-1">
            São necessários pelo menos 3 meses com a mesma cobrança para que ela apareça.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {visiveis.map(item => {
            const cartao = cardById[item.cardId];
            const variou = item.valorMaximo - item.valorMinimo > 0.005;
            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 ${item.ativa ? 'bg-slate-50/70' : 'bg-slate-50/40 opacity-60'}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ background: corDoCartao(cartao?.color).from }}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-700 truncate flex items-center gap-2">
                      {item.nome}
                      {item.origem === 'cadastrada' && (
                        <span className="px-1.5 py-0.5 bg-violet-50 text-violet-600 rounded-full text-[10px] font-medium whitespace-nowrap">
                          cadastrada
                        </span>
                      )}
                      {!item.ativa && (
                        <span className="px-1.5 py-0.5 bg-slate-200 text-slate-600 rounded-full text-[10px] font-medium whitespace-nowrap">
                          parou
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {cartao?.name || 'Cartão removido'} · {item.meses} meses
                      {item.ativa
                        ? (variou ? ` · variou de ${formatCurrency(item.valorMinimo)} a ${formatCurrency(item.valorMaximo)}` : '')
                        : ` · última em ${formatMonthYear(item.ultimoMes)}`}
                    </p>
                  </div>
                </div>
                <div className="text-right whitespace-nowrap">
                  <p className="text-sm font-bold text-slate-800 tabular-nums">{formatCurrency(item.valorAtual)}</p>
                  <p className="text-[11px] text-slate-400 tabular-nums">{formatCurrency(item.valorAtual * 12)}/ano</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {resumo.inativas > 0 && (
        <button
          type="button"
          onClick={() => setMostrarInativas(v => !v)}
          className="mt-4 flex items-center gap-1.5 text-xs font-medium text-violet-600 hover:text-violet-800 print:hidden"
        >
          <ChevronDown size={14} className={`transition-transform ${mostrarInativas ? 'rotate-180' : ''}`} />
          {mostrarInativas
            ? 'Ocultar as que pararam'
            : `Mostrar ${resumo.inativas} que pararam de ser cobradas`}
        </button>
      )}
    </div>
  );
}
