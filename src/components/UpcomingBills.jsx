import { useMemo } from 'react';
import { CalendarClock, CreditCard, Receipt, CheckCircle2 } from 'lucide-react';
import { formatCurrency, formatDate, formatMonthYear, todayISO } from '../utils/format';
import { invoiceMonthForCard, addMonthsToYM, invoiceDueDate, summarizeInvoice } from '../utils/invoice';
import { isBill, billStatus } from '../utils/bills';

const HORIZON_DAYS = 15;

const addDays = (dateStr, days) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

// Próximos vencimentos: contas a pagar (inclusive as atrasadas) + faturas de cartão.
// `onPayBill(tx)` abre a janela de pagamento de uma conta.
export default function UpcomingBills({ transactions, cards, onPayBill }) {
  const items = useMemo(() => {
    const today = todayISO();
    const end = addDays(today, HORIZON_DAYS);

    // Contas pendentes até o fim da janela, por mais antigas que sejam (atrasadas), e as
    // saídas futuras antigas, sem status, que vencem dentro da janela
    const bills = transactions
      .filter(t => {
        if (!isBill(t) || t.date > end) return false;
        if (t.isPending === true) return true;
        return t.isPending === undefined && t.date >= today;
      })
      .map(t => ({
        key: t.id, date: t.date, description: t.description, amount: t.amount, kind: 'bill',
        status: billStatus(t, today), tx: t
      }));

    // Faturas não pagas com vencimento na janela
    const invoiceItems = [];
    cards.forEach(card => {
      const currentYM = invoiceMonthForCard(today, card);
      [addMonthsToYM(currentYM, -1), currentYM, addMonthsToYM(currentYM, 1)].forEach(ym => {
        // O que ainda falta pagar: um pagamento parcial deixa o saldo restante na lista
        const { remaining } = summarizeInvoice(transactions, card.id, ym);
        if (remaining <= 0.005) return;
        const due = invoiceDueDate(ym, card.closingDay, card.dueDay);
        if (due >= today && due <= end) {
          invoiceItems.push({
            key: `inv-${card.id}-${ym}`,
            date: due,
            description: `Fatura ${card.name} (${formatMonthYear(ym)})`,
            amount: remaining,
            kind: 'invoice'
          });
        }
      });
    });

    return [...bills, ...invoiceItems]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 12);
  }, [transactions, cards]);

  const total = items.reduce((acc, i) => acc + i.amount, 0);
  const atrasadas = items.filter(i => i.status === 'atrasada').length;

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col">
      <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-1">
        <CalendarClock size={20} className="text-amber-500" />
        Contas a Vencer
      </h3>
      <p className="text-xs text-slate-400 mb-4">
        Próximos {HORIZON_DAYS} dias{items.length > 0 ? ` · Total: ${formatCurrency(total)}` : ''}
        {atrasadas > 0 && <span className="text-red-600 font-medium"> · {atrasadas} atrasada(s)</span>}
      </p>

      {items.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-slate-400 italic text-sm text-center py-6">
          Nada a vencer nos próximos {HORIZON_DAYS} dias. 🎉
        </div>
      ) : (
        <div className="space-y-2 overflow-y-auto max-h-[300px] pr-1">
          {items.map(item => (
            <div key={item.key} className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 ${item.status === 'atrasada' ? 'bg-red-50' : 'bg-slate-50/70'}`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className={`p-2 rounded-lg flex-shrink-0 ${item.kind === 'invoice' ? 'bg-violet-100 text-violet-600' : item.status === 'atrasada' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'}`}>
                  {item.kind === 'invoice' ? <CreditCard size={15} /> : <Receipt size={15} />}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-700 truncate">{item.description}</p>
                  <p className={`text-[11px] ${item.status === 'atrasada' ? 'text-red-600 font-medium' : 'text-slate-400'}`}>
                    {item.status === 'atrasada' ? 'Venceu em ' : ''}{formatDate(item.date)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-800 whitespace-nowrap">{formatCurrency(item.amount)}</span>
                {item.kind === 'bill' && onPayBill && (
                  <button
                    onClick={() => onPayBill(item.tx)}
                    className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors print:hidden"
                    title="Marcar como paga"
                  >
                    <CheckCircle2 size={17} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
