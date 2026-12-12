import { useState, useMemo } from 'react';
import { Target, X, Loader2 } from 'lucide-react';
import { TYPES, PAYMENT_METHODS, INVOICE_PAYMENT_CATEGORY } from '../constants';
import { formatCurrency, formatMonthYear } from '../utils/format';
import { signedAmount } from '../utils/invoice';

// Gasto do mês por categoria (mesma lógica do gráfico de setores: crédito entra no mês da
// fatura, e estornos abatem do que foi gasto na categoria)
const spentByCategory = (transactions, month) => {
  const monthTx = transactions.filter(t =>
    t.type === TYPES.SAIDA &&
    !t.isInvoicePayment &&
    (t.paymentMethod === PAYMENT_METHODS.CREDIT ? t.invoiceMonth === month : t.date?.startsWith(month))
  );
  return monthTx.reduce((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + signedAmount(t);
    return acc;
  }, {});
};

function BudgetModal({ categories, budgets, saveBudget, onClose, showToast }) {
  const initial = Object.fromEntries(budgets.map(b => [b.category, b.amount.toString()]));
  const [values, setValues] = useState(initial);
  const [isSaving, setIsSaving] = useState(false);

  const editableCategories = categories.filter(c => c !== INVOICE_PAYMENT_CATEGORY);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const changes = [];
      editableCategories.forEach(cat => {
        const newVal = parseFloat(values[cat]) || 0;
        const oldVal = budgets.find(b => b.category === cat)?.amount || 0;
        if (newVal !== oldVal) changes.push(saveBudget(cat, newVal));
      });
      await Promise.all(changes);
      showToast('Orçamentos atualizados!', 'success');
      onClose();
    } catch (error) {
      console.error("Erro ao salvar orçamentos:", error);
      showToast('Erro ao salvar os orçamentos.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50 print:hidden" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-1">
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Target size={20} className="text-emerald-500" />
            Definir Orçamentos
          </h3>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg">
            <X size={18} />
          </button>
        </div>
        <p className="text-xs text-slate-400 mb-4">Teto de gasto mensal por categoria. Deixe vazio (ou 0) para não acompanhar.</p>

        <div className="overflow-y-auto flex-1 space-y-2.5 pr-1">
          {editableCategories.map(cat => (
            <div key={cat} className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-600 truncate">{cat}</span>
              <input
                type="number" min="0" step="10" placeholder="—"
                value={values[cat] ?? ''}
                onChange={(e) => setValues(v => ({ ...v, [cat]: e.target.value }))}
                className="w-28 p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 text-sm text-right"
              />
            </div>
          ))}
        </div>

        <button
          onClick={handleSave}
          disabled={isSaving}
          className="mt-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-medium py-2.5 px-6 rounded-xl transition-colors shadow-sm flex items-center justify-center gap-2"
        >
          {isSaving && <Loader2 size={16} className="animate-spin" />}
          Salvar Orçamentos
        </button>
      </div>
    </div>
  );
}

export default function BudgetSection({ transactions, currentMonthYear, budgets, saveBudget, categories, showToast }) {
  const [showModal, setShowModal] = useState(false);

  const items = useMemo(() => {
    const spent = spentByCategory(transactions, currentMonthYear);
    return budgets
      .map(b => {
        const used = spent[b.category] || 0;
        return { ...b, used, pct: b.amount > 0 ? (used / b.amount) * 100 : 0 };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [budgets, transactions, currentMonthYear]);

  const barColor = (pct) => pct >= 100 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-400' : 'bg-emerald-500';
  const textColor = (pct) => pct >= 100 ? 'text-red-600' : pct >= 70 ? 'text-amber-600' : 'text-slate-500';

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col">
      <div className="flex justify-between items-center mb-1">
        <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Target size={20} className="text-emerald-500" />
          Orçamentos
        </h3>
        <button
          onClick={() => setShowModal(true)}
          className="text-xs font-medium text-emerald-600 hover:text-emerald-700 print:hidden"
        >
          Definir
        </button>
      </div>
      <p className="text-xs text-slate-400 mb-4">Tetos de gasto de {formatMonthYear(currentMonthYear)}</p>

      {items.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-slate-400 italic text-sm text-center py-6">
          Nenhum orçamento definido.<br />Clique em "Definir" para criar tetos de gasto.
        </div>
      ) : (
        <div className="space-y-3.5 overflow-y-auto max-h-[300px] pr-1">
          {items.map(item => (
            <div key={item.category}>
              <div className="flex justify-between items-baseline text-sm mb-1">
                <span className="text-slate-700 font-medium truncate">{item.category}</span>
                <span className={`text-xs font-bold ${textColor(item.pct)} whitespace-nowrap pl-2`}>
                  {formatCurrency(item.used)} / {formatCurrency(item.amount)}
                </span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${barColor(item.pct)}`}
                  style={{ width: `${Math.min(100, item.pct)}%` }}
                />
              </div>
              {item.pct >= 100 && (
                <p className="text-[11px] text-red-500 mt-0.5">
                  Estourou em {formatCurrency(item.used - item.amount)}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <BudgetModal
          categories={categories}
          budgets={budgets}
          saveBudget={saveBudget}
          onClose={() => setShowModal(false)}
          showToast={showToast}
        />
      )}
    </div>
  );
}
