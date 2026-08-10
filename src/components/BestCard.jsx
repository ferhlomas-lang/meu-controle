import { useMemo } from 'react';
import { Sparkle, CreditCard } from 'lucide-react';
import { TYPES, PAYMENT_METHODS, CARD_COLORS } from '../constants';
import { formatCurrency, formatDate, todayISO } from '../utils/format';
import { getInvoiceMonth, invoiceDueDate } from '../utils/invoice';

const daysBetween = (fromStr, toStr) => {
  const [fy, fm, fd] = fromStr.split('-').map(Number);
  const [ty, tm, td] = toStr.split('-').map(Number);
  return Math.round((new Date(ty, tm - 1, td) - new Date(fy, fm - 1, fd)) / 86400000);
};

// Sugere o melhor cartão para comprar HOJE: o que dá mais dias até o pagamento da fatura
export default function BestCard({ cards, transactions }) {
  const ranking = useMemo(() => {
    const today = todayISO();

    // Limite disponível por cartão (mesma lógica da aba Cartões)
    const availableByCard = {};
    cards.forEach(card => {
      if (!card.limit || card.limit <= 0) {
        availableByCard[card.id] = null;
        return;
      }
      const paidMonths = new Set(
        transactions.filter(t => t.isInvoicePayment && t.cardId === card.id).map(t => t.invoiceMonth)
      );
      const unpaid = transactions
        .filter(t => t.type === TYPES.SAIDA && t.paymentMethod === PAYMENT_METHODS.CREDIT
          && t.cardId === card.id && !paidMonths.has(t.invoiceMonth))
        .reduce((acc, t) => acc + t.amount, 0);
      availableByCard[card.id] = card.limit - unpaid;
    });

    return cards
      .map(card => {
        const invoiceMonth = getInvoiceMonth(today, card.closingDay);
        const dueDate = invoiceDueDate(invoiceMonth, card.closingDay, card.dueDay);
        const available = availableByCard[card.id];
        return {
          card,
          dueDate,
          days: daysBetween(today, dueDate),
          available,
          exhausted: available !== null && available <= 0
        };
      })
      // Cartões sem limite disponível vão para o fim da fila, independentemente do vencimento
      .sort((a, b) => {
        if (a.exhausted !== b.exhausted) return a.exhausted ? 1 : -1;
        return b.days - a.days;
      });
  }, [cards, transactions]);

  if (ranking.length === 0) return null;

  const best = ranking[0];
  const others = ranking.filter(r => r !== best);
  const getColor = (id) => CARD_COLORS.find(c => c.id === id) || CARD_COLORS[0];
  const bestColor = getColor(best.card.color);

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col">
      <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-1">
        <Sparkle size={20} className="text-violet-500" />
        Melhor Cartão Hoje
      </h3>
      <p className="text-xs text-slate-400 mb-4">Baseado na data de fechamento de cada cartão</p>

      <div
        className="rounded-2xl p-4 text-white mb-3"
        style={{ background: `linear-gradient(135deg, ${bestColor.from}, ${bestColor.to})` }}
      >
        <div className="flex items-center gap-2 mb-2">
          <CreditCard size={18} />
          <span className="font-bold text-lg">{best.card.name}</span>
        </div>
        <p className="text-sm text-white/90">
          Comprando hoje, você paga só em <strong>{formatDate(best.dueDate)}</strong>
        </p>
        <p className="text-2xl font-bold mt-1">{best.days} dias de prazo</p>
        {best.available !== null && (
          <p className={`text-[11px] mt-1 ${best.available <= 0 ? 'text-red-200 font-bold' : 'text-white/70'}`}>
            {best.available <= 0 ? 'Atenção: limite esgotado!' : `Limite disponível: ${formatCurrency(best.available)}`}
          </p>
        )}
      </div>

      {others.length > 0 && (
        <div className="space-y-1.5">
          {others.map(r => (
            <div key={r.card.id} className="flex justify-between items-center text-sm px-3 py-2 bg-slate-50/70 rounded-xl">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ background: getColor(r.card.color).from }}
                />
                <span className="text-slate-600 truncate">{r.card.name}</span>
              </div>
              <span className="text-xs text-slate-400 whitespace-nowrap pl-2 flex items-center gap-1.5">
                {r.exhausted && (
                  <span className="text-[10px] font-bold text-red-500 bg-red-50 px-1.5 py-0.5 rounded-full">sem limite</span>
                )}
                {r.days} dias · paga {formatDate(r.dueDate)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
