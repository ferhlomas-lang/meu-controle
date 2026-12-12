import { useState, useMemo, useCallback } from 'react';
import {
  CreditCard, PlusCircle, Pencil, Trash2, X, Loader2,
  CheckCircle2, Lock, Unlock, CalendarClock, AlertTriangle, PieChart, Printer
} from 'lucide-react';
import { TYPES, PAYMENT_METHODS, CARD_COLORS, INVOICE_PAYMENT_CATEGORY } from '../constants';
import { formatCurrency, formatDate, formatMonthYear, todayISO } from '../utils/format';
import {
  invoiceMonthForCard, invoiceClosingDate, invoiceDueDate,
  getInvoiceStatus, summarizeInvoice, cardAvailable, round2
} from '../utils/invoice';
import CreditSummary from './CreditSummary';
import Subscriptions from './Subscriptions';
import InvoicePrintView from './InvoicePrintView';
import { AccountSelect } from './AccountPicker';
import { defaultAccount } from '../utils/accounts';

const emptyCard = () => ({
  name: '',
  closingDay: 1,
  dueDay: 10,
  limit: '',
  color: CARD_COLORS[0].id,
  closingDayIncluded: false
});

function CardFormModal({ card, onSave, onClose, showToast }) {
  const [form, setForm] = useState(card ? {
    name: card.name,
    closingDay: card.closingDay,
    dueDay: card.dueDay,
    limit: card.limit || '',
    color: card.color || CARD_COLORS[0].id,
    closingDayIncluded: !!card.closingDayIncluded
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
        color: form.color,
        closingDayIncluded: !!form.closingDayIncluded
      });
      showToast(card ? 'Cartão atualizado!' : 'Cartão adicionado!', 'success');
      onClose();
    } catch (error) {
      console.error("Erro ao salvar cartão:", error);
      showToast('Erro ao salvar o cartão.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = "p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 w-full";
  // Vai até 31: quando o mês for mais curto, a data é ajustada para o último dia dele.
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const diaCurto = Math.max(parseInt(form.closingDay) || 0, parseInt(form.dueDay) || 0) > 28;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50 print:hidden" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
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

          {diaCurto && (
            <p className="col-span-2 text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 -mt-1">
              Nos meses mais curtos, a data usada é o último dia do mês (fevereiro, por exemplo).
            </p>
          )}

          <div className="col-span-2 flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Compra feita no dia do fechamento</label>
            <select
              value={form.closingDayIncluded ? 'nesta' : 'proxima'}
              onChange={(e) => setForm(f => ({ ...f, closingDayIncluded: e.target.value === 'nesta' }))}
              className={inputClass}
            >
              <option value="proxima">Entra na fatura seguinte</option>
              <option value="nesta">Entra na fatura que fecha nesse dia</option>
            </select>
            <p className="text-xs text-slate-400">
              Isso muda de banco para banco. Se as suas faturas nunca batem por causa de compras
              feitas exatamente no dia do fechamento, troque esta opção.
            </p>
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
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Registro do pagamento da fatura. O valor vem preenchido com o que falta pagar,
// mas é editável: pagar menos deixa a fatura como parcial, com o saldo restante à vista.
function PayInvoiceModal({ invoice, ym, accounts = [], onConfirm, onClose }) {
  const [amount, setAmount] = useState(invoice.remaining.toFixed(2));
  const [date, setDate] = useState(invoice.dueDate);
  const [accountId, setAccountId] = useState(defaultAccount(accounts)?.id || null);
  const [isSaving, setIsSaving] = useState(false);

  const valor = parseFloat(amount) || 0;
  const sobra = round2(invoice.remaining - valor);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (valor <= 0) return;
    setIsSaving(true);
    try {
      await onConfirm(valor, date, accountId);
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = "p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 w-full";

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50 print:hidden" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-1">
          <h3 className="text-lg font-bold text-slate-800">Pagar fatura</h3>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg">
            <X size={18} />
          </button>
        </div>
        <p className="text-sm text-slate-500 mb-4">{invoice.card.name} · {formatMonthYear(ym)}</p>

        <div className="grid grid-cols-3 gap-px bg-slate-100 border border-slate-100 rounded-xl overflow-hidden mb-5">
          <div className="bg-white px-3 py-2.5">
            <p className="text-[11px] text-slate-400">Total</p>
            <p className="font-bold text-slate-700 text-sm">{formatCurrency(invoice.total)}</p>
          </div>
          <div className="bg-white px-3 py-2.5">
            <p className="text-[11px] text-slate-400">Já pago</p>
            <p className="font-bold text-slate-700 text-sm">{formatCurrency(invoice.paid)}</p>
          </div>
          <div className="bg-white px-3 py-2.5">
            <p className="text-[11px] text-slate-400">Falta</p>
            <p className="font-bold text-emerald-600 text-sm">{formatCurrency(invoice.remaining)}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Valor pago</label>
            <input
              type="number" step="0.01" min="0.01" required autoFocus
              value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass}
            />
            {valor > 0 && sobra > 0.005 && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                Pagamento parcial: sobram {formatCurrency(sobra)} nesta fatura.
              </p>
            )}
            {valor > 0 && sobra < -0.005 && (
              <p className="text-xs text-slate-500">
                Você está pagando {formatCurrency(-sobra)} a mais do que o saldo desta fatura.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Data do pagamento</label>
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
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
              {isSaving && <Loader2 size={16} className="animate-spin" />}
              Confirmar pagamento
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function CardsView({
  cards, accounts = [], saveCard, deleteCard,
  transactions, addTransactions, deleteTransaction,
  currentMonthYear, showToast, requestConfirm
}) {
  const [cardModal, setCardModal] = useState(null); // null | 'new' | card
  const [payCardId, setPayCardId] = useState(null);     // cartão cuja fatura está sendo paga
  const [printCardId, setPrintCardId] = useState(null); // cartão cuja fatura está sendo impressa
  const [expandedCardId, setExpandedCardId] = useState(null);

  const getColor = (id) => CARD_COLORS.find(c => c.id === id) || CARD_COLORS[0];

  // Faturas do mês filtrado, uma por cartão
  const invoices = useMemo(() => {
    return cards.map(card => {
      const summary = summarizeInvoice(transactions, card.id, currentMonthYear);
      const payments = transactions
        .filter(t => t.isInvoicePayment && t.cardId === card.id && t.invoiceMonth === currentMonthYear)
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      return {
        card,
        ...summary,
        payments,
        status: getInvoiceStatus(currentMonthYear, card, summary),
        closingDate: invoiceClosingDate(currentMonthYear, card.closingDay),
        dueDate: invoiceDueDate(currentMonthYear, card.closingDay, card.dueDay)
      };
    });
  }, [cards, transactions, currentMonthYear]);

  // Capa de cada cartão: fatura em aberto do ciclo atual e limite disponível.
  // O limite usa o saldo devedor (comprado - pago), então pagamento parcial e
  // estorno aparecem corretamente sem nenhum tratamento especial.
  const cardStats = useMemo(() => {
    const result = {};
    cards.forEach(card => {
      const currentYM = invoiceMonthForCard(todayISO(), card);
      const current = summarizeInvoice(transactions, card.id, currentYM);
      result[card.id] = {
        currentYM,
        currentTotal: current.total,
        currentRemaining: current.remaining,
        currentPaid: current.total > 0.005 && current.remaining <= 0.005,
        available: cardAvailable(transactions, card)
      };
    });
    return result;
  }, [cards, transactions]);

  // Sempre lida da lista viva: se um lançamento entrar enquanto o modal está aberto,
  // o valor a pagar acompanha em vez de ficar preso num retrato antigo.
  const payingInvoice = payCardId ? invoices.find(i => i.card.id === payCardId) : null;
  const printingInvoice = printCardId ? invoices.find(i => i.card.id === printCardId) : null;
  const encerrarImpressao = useCallback(() => setPrintCardId(null), []);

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

  const handleConfirmPayment = async (invoice, valor, data, accountId) => {
    try {
      await addTransactions([{
        id: crypto.randomUUID(),
        type: TYPES.SAIDA,
        description: `Fatura ${invoice.card.name} - ${formatMonthYear(currentMonthYear)}`,
        amount: valor,
        category: INVOICE_PAYMENT_CATEGORY,
        date: data,
        paymentMethod: PAYMENT_METHODS.CASH,
        cardId: invoice.card.id,
        invoiceMonth: currentMonthYear,
        groupId: null,
        isInvoicePayment: true,
        isRefund: false,
        accountId: accountId || null,
        isPending: false,
        paidDate: null,
        createdAt: new Date().toISOString()
      }]);
      showToast('Pagamento registrado!', 'success');
      setPayCardId(null);
    } catch {
      showToast('Erro ao registrar o pagamento.', 'error');
    }
  };

  const handleUndoPayment = (invoice) => {
    const ultimo = invoice.payments[invoice.payments.length - 1];
    if (!ultimo) return;
    const restantes = invoice.payments.length - 1;
    requestConfirm({
      title: 'Anular pagamento da fatura?',
      message: restantes > 0
        ? `Será apagado o pagamento de ${formatCurrency(ultimo.amount)} de ${formatDate(ultimo.date)}. Os outros ${restantes} pagamento(s) desta fatura continuam registrados.`
        : `O lançamento de ${formatCurrency(ultimo.amount)} correspondente ao pagamento será apagado.`,
      options: [{ label: 'Anular pagamento', value: 'undo', style: 'danger' }],
      onSelect: async () => {
        try {
          await deleteTransaction(ultimo.id);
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
    parcial: { label: 'Paga em parte', icon: PieChart, cls: 'bg-orange-100 text-orange-700' },
    paga: { label: 'Paga', icon: CheckCircle2, cls: 'bg-emerald-100 text-emerald-700' }
  };

  return (
    <div className="space-y-6">
      <CreditSummary transactions={transactions} cards={cards} />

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
              const stats = cardStats[card.id];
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
                      {stats?.currentPaid && (
                        <span className="text-[10px] bg-emerald-400/30 text-emerald-100 px-1.5 py-0.5 rounded-full font-bold">Paga ✓</span>
                      )}
                    </div>
                    <p className="text-xl font-bold">
                      {formatCurrency(Math.max(0, stats?.currentRemaining || 0))}
                    </p>
                    {stats?.available !== null && stats?.available !== undefined && (
                      <div className="mt-2.5">
                        <div className="flex justify-between text-[11px] text-white/80 mb-1">
                          <span className={stats.available < 0 ? 'text-red-200 font-bold' : ''}>
                            Disponível: {formatCurrency(stats.available)}
                          </span>
                          <span>Limite: {formatCurrency(card.limit)}</span>
                        </div>
                        <div className="h-1.5 bg-white/20 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-white/80 rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(0, Math.min(100, (stats.available / card.limit) * 100))}%` }}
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
              // Compra lançada depois de a fatura ter sido quitada: o saldo reabre sozinho
              const reaberta = inv.paid > 0.005 && inv.remaining > 0.005;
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
                      <div className="text-right">
                        <span className="text-lg font-bold text-slate-800">{formatCurrency(inv.total)}</span>
                        {inv.paid > 0.005 && (
                          <p className="text-[11px] text-slate-400 leading-tight">
                            pago {formatCurrency(inv.paid)}
                            {inv.remaining > 0.005 && <> · falta <strong className="text-orange-600">{formatCurrency(inv.remaining)}</strong></>}
                          </p>
                        )}
                      </div>
                      {inv.purchases.length > 0 && (
                        <button
                          onClick={() => setExpandedCardId(expanded ? null : inv.card.id)}
                          className="text-xs font-medium text-violet-600 hover:text-violet-800 print:hidden"
                        >
                          {expanded ? 'Ocultar' : `Ver ${inv.purchases.length} lançamento(s)`}
                        </button>
                      )}
                      {inv.remaining > 0.005 && (
                        <button
                          onClick={() => setPayCardId(inv.card.id)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium py-2 px-4 rounded-xl transition-colors shadow-sm flex items-center gap-1.5 print:hidden"
                        >
                          {inv.paid > 0.005 ? 'Pagar o restante' : 'Registrar Pagamento'}
                        </button>
                      )}
                      {(inv.purchases.length > 0 || inv.payments.length > 0) && (
                        <button
                          onClick={() => setPrintCardId(inv.card.id)}
                          className="p-2 text-slate-400 hover:text-violet-600 hover:bg-violet-50 rounded-lg transition-colors print:hidden"
                          title="Imprimir esta fatura ou salvar em PDF"
                        >
                          <Printer size={15} />
                        </button>
                      )}
                      {inv.payments.length > 0 && (
                        <button
                          onClick={() => handleUndoPayment(inv)}
                          className="text-xs font-medium text-slate-400 hover:text-red-500 print:hidden"
                          title={`Último pagamento em ${formatDate(inv.payments[inv.payments.length - 1].date)}`}
                        >
                          Anular
                        </button>
                      )}
                    </div>
                  </div>

                  {reaberta && (
                    <div className="px-4 py-2.5 bg-amber-50 border-t border-amber-100 flex items-start gap-2 text-xs text-amber-800">
                      <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                      <span>
                        Esta fatura já recebeu {formatCurrency(inv.paid)}, mas o total subiu para {formatCurrency(inv.total)}.
                        Ainda faltam <strong>{formatCurrency(inv.remaining)}</strong> — provavelmente um lançamento entrou depois do pagamento.
                      </span>
                    </div>
                  )}

                  {expanded && (
                    <div className="divide-y divide-slate-50">
                      {inv.purchases.map(p => (
                        <div key={p.id} className="px-4 py-2.5 flex justify-between items-center text-sm">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-slate-400 text-xs whitespace-nowrap">{formatDate(p.date)}</span>
                            <span className="font-medium text-slate-700 truncate">{p.description}</span>
                            {p.isRefund && (
                              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full text-[11px] font-medium whitespace-nowrap">estorno</span>
                            )}
                            <span className="px-2 py-0.5 bg-slate-100 rounded-full text-[11px] text-slate-500 whitespace-nowrap hidden sm:inline">{p.category}</span>
                          </div>
                          <span className={`font-bold whitespace-nowrap pl-3 ${p.isRefund ? 'text-emerald-600' : 'text-slate-700'}`}>
                            {p.isRefund ? '- ' : ''}{formatCurrency(p.amount)}
                          </span>
                        </div>
                      ))}
                      {inv.payments.map(p => (
                        <div key={p.id} className="px-4 py-2.5 flex justify-between items-center text-sm bg-emerald-50/40">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-slate-400 text-xs whitespace-nowrap">{formatDate(p.date)}</span>
                            <span className="font-medium text-emerald-700 truncate">Pagamento registrado</span>
                          </div>
                          <span className="font-bold text-emerald-700 whitespace-nowrap pl-3">- {formatCurrency(p.amount)}</span>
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

      {cards.length > 0 && <Subscriptions transactions={transactions} cards={cards} />}

      {printingInvoice && (
        <InvoicePrintView
          key={printingInvoice.card.id}
          invoice={printingInvoice}
          ym={currentMonthYear}
          onDone={encerrarImpressao}
        />
      )}

      {payingInvoice && (
        <PayInvoiceModal
          key={payingInvoice.card.id}
          invoice={payingInvoice}
          ym={currentMonthYear}
          accounts={accounts}
          onConfirm={(valor, data, accountId) => handleConfirmPayment(payingInvoice, valor, data, accountId)}
          onClose={() => setPayCardId(null)}
        />
      )}
    </div>
  );
}
