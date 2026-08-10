import { useState, useMemo } from 'react';
import {
  CreditCard, PlusCircle, Pencil, Trash2, X, Loader2,
  CheckCircle2, Lock, Unlock, CalendarClock
} from 'lucide-react';
import { TYPES, PAYMENT_METHODS, CARD_COLORS, INVOICE_PAYMENT_CATEGORY } from '../constants';
import { formatCurrency, formatDate, formatMonthYear, todayISO } from '../utils/format';
import { getInvoiceMonth, invoiceClosingDate, invoiceDueDate, getInvoiceStatus } from '../utils/invoice';

const emptyCard = () => ({
  name: '',
  closingDay: 1,
  dueDay: 10,
  limit: '',
  color: CARD_COLORS[0].id
});

function CardFormModal({ card, onSave, onClose, showToast }) {
  const [form, setForm] = useState(card ? {
    name: card.name,
    closingDay: card.closingDay,
    dueDay: card.dueDay,
    limit: card.limit || '',
    color: card.color || CARD_COLORS[0].id
  } : emptyCard());
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSave({
        ...(card ? { id: card.id } : {}),
        name: form.name.trim(),
        closingDay: parseInt(form.closingDay),
        dueDay: parseInt(form.dueDay),
        limit: form.limit ? parseFloat(form.limit) : null,
        color: form.color
      });
      showToast(card ? 'Cartão atualizado!' : 'Cartão adicionado!', 'success');
      onClose();
    } catch (error) {
      console.error("Erro ao guardar cartão:", error);
      showToast('Erro ao guardar o cartão.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = "p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 w-full";
  const days = Array.from({ length: 28 }, (_, i) => i + 1);

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50 print:hidden" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-slate-800">{card ? 'Editar Cartão' : 'Novo Cartão de Crédito'}</h3>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5 col-span-2">
            <label className="text-sm font-medium text-slate-600">Nome do Cartão</label>
            <input
              type="text" required placeholder="Ex: Nubank, Itaú, Inter..."
              value={form.name} onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Dia de Fechamento</label>
            <select value={form.closingDay} onChange={(e) => setForm(f => ({ ...f, closingDay: e.target.value }))} className={inputClass}>
              {days.map(d => <option key={d} value={d}>Dia {d}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Dia de Pagamento</label>
            <select value={form.dueDay} onChange={(e) => setForm(f => ({ ...f, dueDay: e.target.value }))} className={inputClass}>
              {days.map(d => <option key={d} value={d}>Dia {d}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5 col-span-2">
            <label className="text-sm font-medium text-slate-600">Limite (opcional)</label>
            <input
              type="number" step="0.01" min="0" placeholder="0,00"
              value={form.limit} onChange={(e) => setForm(f => ({ ...f, limit: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-1.5 col-span-2">
            <label className="text-sm font-medium text-slate-600">Cor</label>
            <div className="flex gap-2 flex-wrap">
              {CARD_COLORS.map(c => (
                <button
                  key={c.id} type="button" title={c.label}
                  onClick={() => setForm(f => ({ ...f, color: c.id }))}
                  className={`w-9 h-9 rounded-lg transition-transform ${form.color === c.id ? 'ring-2 ring-offset-2 ring-emerald-500 scale-110' : ''}`}
                  style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})` }}
                />
              ))}
            </div>
          </div>
          <div className="col-span-2 flex justify-end gap-3 mt-2">
            <button type="button" onClick={onClose} className="py-2.5 px-5 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-50">
              Cancelar
            </button>
            <button
              type="submit" disabled={isSaving}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-medium py-2.5 px-6 rounded-xl transition-colors shadow-sm flex items-center gap-2"
            >
              {isSaving && <Loader2 size={16} className="animate-spin" />}
              Guardar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function CardsView({
  cards, saveCard, deleteCard,
  transactions, addTransactions, deleteTransaction,
  currentMonthYear, showToast, requestConfirm
}) {
  const [cardModal, setCardModal] = useState(null); // null | 'new' | card
  const [payingCardId, setPayingCardId] = useState(null);
  const [expandedCardId, setExpandedCardId] = useState(null);

  const getColor = (id) => CARD_COLORS.find(c => c.id === id) || CARD_COLORS[0];

  // Compras no crédito agrupadas por cartão para a fatura do mês filtrado
  const invoices = useMemo(() => {
    return cards.map(card => {
      const purchases = transactions
        .filter(t => t.type === TYPES.SAIDA && t.paymentMethod === PAYMENT_METHODS.CREDIT
          && t.cardId === card.id && t.invoiceMonth === currentMonthYear)
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      const total = purchases.reduce((acc, t) => acc + t.amount, 0);
      const paymentTx = transactions.find(t =>
        t.isInvoicePayment && t.cardId === card.id && t.invoiceMonth === currentMonthYear
      );
      const status = getInvoiceStatus(currentMonthYear, card, !!paymentTx);
      return {
        card, purchases, total, paymentTx, status,
        closingDate: invoiceClosingDate(currentMonthYear, card.closingDay),
        dueDate: invoiceDueDate(currentMonthYear, card.closingDay, card.dueDay)
      };
    });
  }, [cards, transactions, currentMonthYear]);

  // Estatísticas de cada cartão para a capa: fatura atual, se já foi paga (baixa imediata,
  // mesmo antes do fechamento) e limite disponível (compras não pagas consomem o limite;
  // pagar uma fatura libera o valor correspondente)
  const cardStats = useMemo(() => {
    const result = {};
    cards.forEach(card => {
      const paidMonths = new Set(
        transactions
          .filter(t => t.isInvoicePayment && t.cardId === card.id)
          .map(t => t.invoiceMonth)
      );
      const purchases = transactions.filter(t =>
        t.type === TYPES.SAIDA && t.paymentMethod === PAYMENT_METHODS.CREDIT && t.cardId === card.id
      );
      const unpaidTotal = purchases
        .filter(t => !paidMonths.has(t.invoiceMonth))
        .reduce((acc, t) => acc + t.amount, 0);
      const currentYM = getInvoiceMonth(todayISO(), card.closingDay);
      const currentTotal = purchases
        .filter(t => t.invoiceMonth === currentYM)
        .reduce((acc, t) => acc + t.amount, 0);
      const currentPaid = paidMonths.has(currentYM);
      const hasLimit = card.limit !== null && card.limit !== undefined && card.limit > 0;
      result[card.id] = {
        currentTotal,
        currentPaid,
        available: hasLimit ? card.limit - unpaidTotal : null
      };
    });
    return result;
  }, [cards, transactions]);

  const handleDeleteCard = (card) => {
    const hasTx = transactions.some(t => t.cardId === card.id);
    requestConfirm({
      title: `Excluir cartão ${card.name}?`,
      message: hasTx
        ? 'Os lançamentos já feitos neste cartão NÃO serão apagados — continuarão no histórico.'
        : 'Esta ação não pode ser desfeita.',
      options: [{ label: 'Excluir cartão', value: 'delete', style: 'danger' }],
      onSelect: async () => {
        try {
          await deleteCard(card.id);
          showToast('Cartão excluído.', 'success');
        } catch {
          showToast('Erro ao excluir o cartão.', 'error');
        }
      }
    });
  };

  const handlePayInvoice = (invoice) => {
    requestConfirm({
      title: `Pagar fatura de ${formatMonthYear(currentMonthYear)}?`,
      message: `Será registada uma saída de ${formatCurrency(invoice.total)} (${invoice.card.name}) com data de ${formatDate(invoice.dueDate)}.`,
      options: [{ label: 'Confirmar pagamento', value: 'pay', style: 'primary' }],
      onSelect: async () => {
        setPayingCardId(invoice.card.id);
        try {
          await addTransactions([{
            id: crypto.randomUUID(),
            type: TYPES.SAIDA,
            description: `Fatura ${invoice.card.name} - ${formatMonthYear(currentMonthYear)}`,
            amount: invoice.total,
            category: INVOICE_PAYMENT_CATEGORY,
            date: invoice.dueDate,
            paymentMethod: PAYMENT_METHODS.CASH,
            cardId: invoice.card.id,
            invoiceMonth: currentMonthYear,
            groupId: null,
            isInvoicePayment: true,
            createdAt: new Date().toISOString()
          }]);
          showToast('Pagamento da fatura registado!', 'success');
        } catch {
          showToast('Erro ao registar o pagamento.', 'error');
        } finally {
          setPayingCardId(null);
        }
      }
    });
  };

  const handleUndoPayment = (invoice) => {
    requestConfirm({
      title: 'Anular pagamento da fatura?',
      message: 'O lançamento de saída correspondente ao pagamento será apagado.',
      options: [{ label: 'Anular pagamento', value: 'undo', style: 'danger' }],
      onSelect: async () => {
        try {
          await deleteTransaction(invoice.paymentTx.id);
          showToast('Pagamento anulado.', 'success');
        } catch {
          showToast('Erro ao anular o pagamento.', 'error');
        }
      }
    });
  };

  const statusBadge = {
    aberta: { label: 'Aberta', icon: Unlock, cls: 'bg-blue-100 text-blue-700' },
    fechada: { label: 'Fechada - aguarda pagamento', icon: Lock, cls: 'bg-amber-100 text-amber-700' },
    paga: { label: 'Paga', icon: CheckCircle2, cls: 'bg-emerald-100 text-emerald-700' }
  };

  return (
    <div className="space-y-6">
      {/* Meus Cartões */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div className="flex justify-between items-center mb-5">
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <CreditCard className="text-violet-500" />
            Meus Cartões
          </h3>
          <button
            onClick={() => setCardModal('new')}
            className="bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium py-2 px-4 rounded-xl transition-colors shadow-sm flex items-center gap-2 print:hidden"
          >
            <PlusCircle size={16} />
            Novo Cartão
          </button>
        </div>

        {cards.length === 0 ? (
          <div className="text-center py-10 text-slate-400">
            <CreditCard size={40} className="mx-auto mb-3 opacity-40" />
            <p className="text-sm">Nenhum cartão cadastrado ainda.</p>
            <p className="text-xs mt-1">Cadastre os seus cartões para lançar compras no crédito e controlar as faturas.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {cards.map(card => {
              const color = getColor(card.color);
              return (
                <div
                  key={card.id}
                  className="relative rounded-2xl p-5 text-white shadow-md overflow-hidden min-h-[150px] flex flex-col justify-between"
                  style={{ background: `linear-gradient(135deg, ${color.from}, ${color.to})` }}
                >
                  <div className="absolute -right-6 -bottom-8 opacity-10 pointer-events-none">
                    <CreditCard size={120} />
                  </div>
                  <div className="flex justify-between items-start relative z-10">
                    <span className="font-bold text-lg">{card.name}</span>
                    <div className="flex gap-1 print:hidden">
                      <button onClick={() => setCardModal(card)} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/25 transition-colors" title="Editar">
                        <Pencil size={14} />
                      </button>
                      <button onClick={() => handleDeleteCard(card)} className="p-1.5 rounded-lg bg-white/10 hover:bg-red-500/60 transition-colors" title="Excluir">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="relative z-10">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-xs text-white/70">Fatura atual</p>
                      {cardStats[card.id]?.currentPaid && (
                        <span className="text-[10px] bg-emerald-400/30 text-emerald-100 px-1.5 py-0.5 rounded-full font-bold">Paga ✓</span>
                      )}
                    </div>
                    <p className="text-xl font-bold">
                      {formatCurrency(cardStats[card.id]?.currentPaid ? 0 : (cardStats[card.id]?.currentTotal || 0))}
                    </p>
                    {cardStats[card.id]?.available !== null && (
                      <div className="mt-2.5">
                        <div className="flex justify-between text-[11px] text-white/80 mb-1">
                          <span className={cardStats[card.id].available < 0 ? 'text-red-200 font-bold' : ''}>
                            Disponível: {formatCurrency(cardStats[card.id].available)}
                          </span>
                          <span>Limite: {formatCurrency(card.limit)}</span>
                        </div>
                        <div className="h-1.5 bg-white/20 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-white/80 rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(0, Math.min(100, (cardStats[card.id].available / card.limit) * 100))}%` }}
                          />
                        </div>
                      </div>
                    )}
                    <div className="flex justify-between items-end mt-2 text-[11px] text-white/70">
                      <span>Fecha dia {card.closingDay} · Vence dia {card.dueDay}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Faturas do mês filtrado */}
      {cards.length > 0 && (
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <h3 className="text-lg font-bold text-slate-800 mb-1 flex items-center gap-2">
            <CalendarClock className="text-violet-500" />
            Faturas de {formatMonthYear(currentMonthYear)}
          </h3>
          <p className="text-xs text-slate-400 mb-5">Use o filtro de mês no topo da página para ver faturas de outros meses.</p>

          <div className="space-y-4">
            {invoices.map(inv => {
              const badge = statusBadge[inv.status];
              const BadgeIcon = badge.icon;
              const expanded = expandedCardId === inv.card.id;
              return (
                <div key={inv.card.id} className="border border-slate-100 rounded-2xl overflow-hidden">
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/60">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white flex-shrink-0"
                        style={{ background: `linear-gradient(135deg, ${getColor(inv.card.color).from}, ${getColor(inv.card.color).to})` }}
                      >
                        <CreditCard size={18} />
                      </div>
                      <div>
                        <p className="font-bold text-slate-800">{inv.card.name}</p>
                        <p className="text-xs text-slate-400">
                          Fecha em {formatDate(inv.closingDate)} · Vence em {formatDate(inv.dueDate)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${badge.cls}`}>
                        <BadgeIcon size={12} />
                        {badge.label}
                      </span>
                      <span className="text-lg font-bold text-slate-800">{formatCurrency(inv.total)}</span>
                      {inv.purchases.length > 0 && (
                        <button
                          onClick={() => setExpandedCardId(expanded ? null : inv.card.id)}
                          className="text-xs font-medium text-violet-600 hover:text-violet-800 print:hidden"
                        >
                          {expanded ? 'Ocultar' : `Ver ${inv.purchases.length} compra(s)`}
                        </button>
                      )}
                      {inv.status !== 'paga' && inv.total > 0 && (
                        <button
                          onClick={() => handlePayInvoice(inv)}
                          disabled={payingCardId === inv.card.id}
                          className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white text-xs font-medium py-2 px-4 rounded-xl transition-colors shadow-sm flex items-center gap-1.5 print:hidden"
                        >
                          {payingCardId === inv.card.id && <Loader2 size={12} className="animate-spin" />}
                          Registrar Pagamento
                        </button>
                      )}
                      {inv.status === 'paga' && (
                        <button
                          onClick={() => handleUndoPayment(inv)}
                          className="text-xs font-medium text-slate-400 hover:text-red-500 print:hidden"
                          title={`Pago em ${formatDate(inv.paymentTx?.date)}`}
                        >
                          Anular
                        </button>
                      )}
                    </div>
                  </div>

                  {expanded && (
                    <div className="divide-y divide-slate-50">
                      {inv.purchases.map(p => (
                        <div key={p.id} className="px-4 py-2.5 flex justify-between items-center text-sm">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-slate-400 text-xs whitespace-nowrap">{formatDate(p.date)}</span>
                            <span className="font-medium text-slate-700 truncate">{p.description}</span>
                            <span className="px-2 py-0.5 bg-slate-100 rounded-full text-[11px] text-slate-500 whitespace-nowrap hidden sm:inline">{p.category}</span>
                          </div>
                          <span className="font-bold text-slate-700 whitespace-nowrap pl-3">{formatCurrency(p.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {cardModal && (
        <CardFormModal
          card={cardModal === 'new' ? null : cardModal}
          onSave={saveCard}
          onClose={() => setCardModal(null)}
          showToast={showToast}
        />
      )}
    </div>
  );
}
