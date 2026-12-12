import { useMemo } from 'react';
import { AlertTriangle, CalendarClock, Lock } from 'lucide-react';
import { formatCurrency, formatDate, formatMonthYear } from '../utils/format';
import { cardAlerts } from '../utils/forecast';

// Só o que dá para agir hoje. Some sozinho quando você resolve.
export default function CardAlerts({ transactions, cards, onVerFaturas }) {
  const avisos = useMemo(() => cardAlerts(transactions, cards), [transactions, cards]);

  if (avisos.length === 0) return null;

  const estilo = {
    atrasada: {
      icone: AlertTriangle,
      caixa: 'bg-red-50 border-red-200',
      icone_cls: 'bg-red-100 text-red-600',
      titulo: 'text-red-800',
      texto: 'text-red-700'
    },
    vencimento: {
      icone: CalendarClock,
      caixa: 'bg-amber-50 border-amber-200',
      icone_cls: 'bg-amber-100 text-amber-700',
      titulo: 'text-amber-900',
      texto: 'text-amber-800'
    },
    fechamento: {
      icone: Lock,
      caixa: 'bg-violet-50 border-violet-200',
      icone_cls: 'bg-violet-100 text-violet-600',
      titulo: 'text-violet-900',
      texto: 'text-violet-800'
    }
  };

  const emDias = (n) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`);
  const haDias = (n) => (n === 1 ? 'há 1 dia' : `há ${n} dias`);

  const textoDoAviso = (a) => {
    if (a.tipo === 'atrasada') {
      return {
        titulo: `Fatura do ${a.card.name} venceu ${haDias(a.dias)}`,
        detalhe: `${formatCurrency(a.valor)} em aberto · fatura de ${formatMonthYear(a.invoiceYM)} · venceu em ${formatDate(a.data)}`
      };
    }
    if (a.tipo === 'vencimento') {
      return {
        titulo: `Fatura do ${a.card.name} vence ${emDias(a.dias)}`,
        detalhe: `${formatCurrency(a.valor)} a pagar · vence em ${formatDate(a.data)}`
      };
    }
    return {
      titulo: `${a.card.name} fecha ${emDias(a.dias)}`,
      detalhe: a.valor > 0
        ? `${formatCurrency(a.valor)} nesta fatura · comprando depois de ${formatDate(a.data)} você ganha um mês de prazo`
        : `Comprando depois de ${formatDate(a.data)} você ganha um mês de prazo`
    };
  };

  return (
    <div className="space-y-2 print:hidden">
      {avisos.map(aviso => {
        const e = estilo[aviso.tipo];
        const Icone = e.icone;
        const { titulo, detalhe } = textoDoAviso(aviso);
        const acionavel = aviso.tipo !== 'fechamento' && !!onVerFaturas;
        return (
          <div key={aviso.id} className={`flex items-center gap-3 border rounded-2xl px-4 py-3 ${e.caixa}`}>
            <div className={`p-2 rounded-lg flex-shrink-0 ${e.icone_cls}`}>
              <Icone size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-bold ${e.titulo}`}>{titulo}</p>
              <p className={`text-xs ${e.texto}`}>{detalhe}</p>
            </div>
            {acionavel && (
              <button
                type="button"
                onClick={() => onVerFaturas(aviso.invoiceYM)}
                className={`text-xs font-medium whitespace-nowrap underline underline-offset-2 hover:no-underline ${e.titulo}`}
              >
                Ver fatura
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
