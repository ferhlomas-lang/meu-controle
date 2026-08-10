import { useMemo } from 'react';
import { CalendarClock, CreditCard, Receipt } from 'lucide-react';
import { TYPES, PAYMENT_METHODS } from '../constants';
import { formatCurrency, formatDate, formatMonthYear, todayISO } from '../utils/format';
import { getInvoiceMonth, addMonthsToYM, invoiceDueDate } from '../utils/invoice';

const HORIZON_DAYS = 15;

const addDays = (dateStr, days) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

// Próximos vencimentos: lançamentos futuros (ex.: parcelas e contas fixas) + faturas de cartão
export default function UpcomingBills({ transactions, cards }) {
  const items = useMemo(() => {
    const today = todayISO();
    const end = addDays(today, HORIZON_DAYS);

    // Saídas em dinheiro/débito com data futura dentro da janela
    const bills = transactions
      .filter(t =>
        t.type === TYPES.SAIDA &&
        t.paymentMethod !== PAYMENT_METHODS.CREDIT &&
        !t.isInvoicePayment &&
        t.date >= today && t.date <= end
      )
      .map(t => ({ key: t.id, date: t.date, description: t.description, amount: t.amount, kind: 'bill' }));

    // Faturas não pagas com vencimento na janela
    const invoiceItems = [];
    cards.forEach(card => {
      const currentYM = getInvoiceMonth(today, card.closingDay);
      [addMonthsToYM(currentYM, -1), currentYM, addMonthsToYM(currentYM, 1)].forEach(ym => {
        const total = transactions
          .filter(t => t.type === TYPES.SAIDA && t.paymentMethod === PAYMENT_METHODS.CREDIT
            && t.cardId === card.id && t.invoiceMonth === ym)
          .reduce((acc, t) => acc + t.amount, 0);
        if (total <= 0) return;
        const isPaid = transactions.some(t => t.isInvoicePayment && t.cardId === card.id && t.invoiceMonth === ym);
        if (isPaid) return;
        const due = invoiceDueDate(ym, card.closingDay, card.dueDay);
        if (due >= today && due <= end) {
          invoiceItems.push({
            key: `inv-${card.id}-${ym}`,
            date: due,
            description: `Fatura ${card.name} (${formatMonthYear(ym)})`,
            amount: total,
            kind: 'invoice'
          });
        }
      });
    });

    return [...bills, ...invoiceItems]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 8);
  }, [transactions, cards]);

  const total = items.reduce((acc, i) => acc + i.amount, 0);

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col">
      <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-1">
        <CalendarClock size={20} className="text-amber-500" />
        Contas a Vencer
      </h3>
      <p className="text-xs text-slate-400 mb-4">
        Próximos {HORIZON_DAYS} dias{items.length > 0 ? ` · Total: ${formatCurrency(total)}` : ''}
      </p>

      {items.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-slate-400 italic text-sm text-center py-6">
          Nada a vencer nos próximos {HORIZON_DAYS} dias. 🎉
        </div>
      ) : (
        <div className="space-y-2 overflow-y-auto max-h-[300px] pr-1">
          {items.map(item => (
            <div key={item.key} className="flex items-center justify-between gap-3 bg-slate-50/70 rounded-xl px-3.5 py-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`p-2 rounded-lg flex-shrink-0 ${item.kind === 'invoice' ? 'bg-violet-100 text-violet-600' : 'bg-amber-100 text-amber-600'}`}>
                  {item.kind === 'invoice' ? <CreditCard size={15} /> : <Receipt size={15} />}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-700 truncate">{item.description}</p>
                  <p className="text-[11px] text-slate-400">{formatDate(item.date)}</p>
                </div>
              </div>
              <span className="text-sm font-bold text-slate-800 whitespace-nowrap">{formatCurrency(item.amount)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
