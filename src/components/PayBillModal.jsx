import { useState } from 'react';
import { X, Loader2, CheckCircle2 } from 'lucide-react';
import { formatCurrency, formatDate, todayISO } from '../utils/format';
import { resolveAccountId } from '../utils/accounts';
import { AccountSelect } from './AccountPicker';

// Marca uma conta a pagar como paga. O valor pode ser ajustado (a conta de luz que veio
// diferente do previsto) e a data é a do pagamento, que é a que mexe no saldo.
export default function PayBillModal({ tx, accounts, onConfirm, onClose }) {
  const [amount, setAmount] = useState(tx.amount.toFixed(2));
  const [paidDate, setPaidDate] = useState(todayISO());
  const [accountId, setAccountId] = useState(resolveAccountId(tx, accounts));
  const [isSaving, setIsSaving] = useState(false);

  const valor = parseFloat(amount) || 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (valor <= 0) return;
    setIsSaving(true);
    try {
      await onConfirm({ amount: valor, paidDate, accountId: accounts.length ? accountId : (tx.accountId ?? null) });
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = "p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 w-full";

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50 print:hidden" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-1">
          <h3 className="text-lg font-bold text-slate-800">Pagar conta</h3>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg">
            <X size={18} />
          </button>
        </div>
        <p className="text-sm text-slate-500 mb-5">
          {tx.description} · vence em {formatDate(tx.date)} · {formatCurrency(tx.amount)}
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Valor pago</label>
            <input
              type="number" step="0.01" min="0.01" required autoFocus
              value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass}
            />
            {valor > 0 && Math.abs(valor - tx.amount) > 0.005 && (
              <p className="text-xs text-slate-500">O valor do lançamento passa a ser {formatCurrency(valor)}.</p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Data do pagamento</label>
            <input type="date" required value={paidDate} onChange={(e) => setPaidDate(e.target.value)} className={inputClass} />
          </div>

          {accounts.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-600">Pago com a conta</label>
              <AccountSelect accounts={accounts} value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass} />
            </div>
          )}

          <div className="flex justify-end gap-3 mt-1">
            <button type="button" onClick={onClose} className="py-2.5 px-5 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-50">
              Cancelar
            </button>
            <button
              type="submit" disabled={isSaving || valor <= 0}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-medium py-2.5 px-6 rounded-xl transition-colors shadow-sm flex items-center gap-2"
            >
              {isSaving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              Confirmar pagamento
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
