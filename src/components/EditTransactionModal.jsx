import { useState, useMemo } from 'react';
import { X, Loader2, CreditCard, Undo2 } from 'lucide-react';
import { TYPES, CATEGORIES, PAYMENT_METHODS } from '../constants';
import { formatMonthYear } from '../utils/format';
import { invoiceMonthForCard } from '../utils/invoice';

// Edição de um lançamento individual (uma parcela de cada vez)
export default function EditTransactionModal({ tx, cards, categories, onSave, onClose, showToast }) {
  const [form, setForm] = useState({
    type: tx.type,
    description: tx.description,
    amount: tx.amount.toString(),
    category: tx.category,
    date: tx.date,
    paymentTarget: tx.paymentMethod === PAYMENT_METHODS.CREDIT && tx.cardId ? `card:${tx.cardId}` : 'cash',
    isRefund: !!tx.isRefund
  });
  const [isSaving, setIsSaving] = useState(false);

  const selectedCard = useMemo(() => {
    if (!form.paymentTarget.startsWith('card:')) return null;
    return cards.find(c => c.id === form.paymentTarget.slice(5)) || null;
  }, [form.paymentTarget, cards]);

  // Lista de categorias do tipo; garante que a categoria atual (ex.: antiga ou removida) continue selecionável
  const categoryOptions = (type) => categories?.[type] || CATEGORIES[type];
  const currentOptions = categoryOptions(form.type).includes(form.category)
    ? categoryOptions(form.type)
    : [form.category, ...categoryOptions(form.type)];

  const isCreditAvailable = form.type === TYPES.SAIDA && !tx.isInvoicePayment;
  const invoiceMonth = selectedCard && isCreditAvailable
    ? invoiceMonthForCard(form.date, selectedCard)
    : null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    const inputValue = type === 'checkbox' ? checked : value;
    setForm(prev => {
      const next = { ...prev, [name]: inputValue };
      if (name === 'type') {
        next.category = categoryOptions(value)[0];
        if (value !== TYPES.SAIDA) next.paymentTarget = 'cash';
      }
      // Fora do cartão não existe estorno de fatura
      if (name === 'paymentTarget' && inputValue === 'cash') next.isRefund = false;
      if (name === 'type' && value !== TYPES.SAIDA) next.isRefund = false;
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const isCredit = !!selectedCard && isCreditAvailable;
      await onSave(tx.id, {
        type: form.type,
        description: form.description,
        amount: parseFloat(form.amount),
        category: form.category,
        date: form.date,
        paymentMethod: isCredit ? PAYMENT_METHODS.CREDIT : PAYMENT_METHODS.CASH,
        cardId: isCredit ? selectedCard.id : null,
        invoiceMonth: isCredit ? invoiceMonth : null,
        isRefund: isCredit && !!form.isRefund
      });
      showToast('Lançamento atualizado!', 'success');
      onClose();
    } catch (error) {
      console.error("Erro ao atualizar:", error);
      showToast('Erro ao atualizar. Tente novamente.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = "p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 w-full";

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50 print:hidden" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-slate-800">Editar Lançamento</h3>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg">
            <X size={18} />
          </button>
        </div>

        {tx.groupId && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-4">
            Este lançamento faz parte de um grupo parcelado/recorrente. A edição afeta apenas esta parcela.
          </p>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Tipo</label>
            <select name="type" value={form.type} onChange={handleChange} className={inputClass} disabled={tx.isInvoicePayment}>
              <option value={TYPES.ENTRADA}>Entrada</option>
              <option value={TYPES.SAIDA}>Saída</option>
              <option value={TYPES.INVESTIMENTO}>Investimento</option>
              <option value={TYPES.RESGATE}>Resgate de Investimento</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Categoria</label>
            <select name="category" value={form.category} onChange={handleChange} className={inputClass}>
              {currentOptions.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {isCreditAvailable && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label className="text-sm font-medium text-slate-600">Forma de Pagamento</label>
              <select name="paymentTarget" value={form.paymentTarget} onChange={handleChange} className={inputClass}>
                <option value="cash">Dinheiro / Débito / Pix</option>
                {cards.map(card => (
                  <option key={card.id} value={`card:${card.id}`}>💳 {card.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Data</label>
            <input type="date" name="date" required value={form.date} onChange={handleChange} className={inputClass} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Valor</label>
            <input type="number" name="amount" step="0.01" min="0" required value={form.amount} onChange={handleChange} className={inputClass} />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label className="text-sm font-medium text-slate-600">Descrição</label>
            <input type="text" name="description" required value={form.description} onChange={handleChange} className={inputClass} />
          </div>

          {selectedCard && isCreditAvailable && (
            <div className="sm:col-span-2 flex items-start gap-2">
              <input
                type="checkbox" id="editIsRefund" name="isRefund"
                checked={form.isRefund} onChange={handleChange}
                className="w-4 h-4 mt-0.5 text-emerald-600 bg-slate-100 border-slate-300 rounded focus:ring-emerald-500 cursor-pointer"
              />
              <label htmlFor="editIsRefund" className="text-sm text-slate-700 cursor-pointer">
                <span className="font-medium">Estorno, reembolso ou cashback</span>
                <span className="text-slate-400"> — abate da fatura em vez de somar.</span>
              </label>
            </div>
          )}

          {invoiceMonth && (
            <div className={`sm:col-span-2 flex items-center gap-2 text-sm border rounded-xl px-4 py-2.5 ${form.isRefund ? 'text-emerald-700 bg-emerald-50 border-emerald-100' : 'text-violet-700 bg-violet-50 border-violet-100'}`}>
              {form.isRefund ? <Undo2 size={16} /> : <CreditCard size={16} />}
              {form.isRefund
                ? <>Vai <strong>abater</strong> da fatura de <strong>{formatMonthYear(invoiceMonth)}</strong> do cartão {selectedCard.name}.</>
                : <>Entrará na fatura de <strong>{formatMonthYear(invoiceMonth)}</strong> do cartão {selectedCard.name}.</>}
            </div>
          )}

          <div className="sm:col-span-2 flex justify-end gap-3 mt-2">
            <button type="button" onClick={onClose} className="py-2.5 px-5 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-50">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-medium py-2.5 px-6 rounded-xl transition-colors shadow-sm flex items-center gap-2"
            >
              {isSaving && <Loader2 size={16} className="animate-spin" />}
              Guardar Alterações
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
