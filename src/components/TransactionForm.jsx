import { useState, useMemo } from 'react';
import { PlusCircle, Sparkles, Loader2, CreditCard, Settings2, Undo2 } from 'lucide-react';
import { TYPES, CATEGORIES, PAYMENT_METHODS } from '../constants';
import { todayISO, formatMonthYear } from '../utils/format';
import { invoiceMonthForCard, addMonthsToYM } from '../utils/invoice';
import { smartFillTransaction, warmupAI } from '../services/gemini';
import CategoryManagerModal from './CategoryManagerModal';
import { PaymentTargetSelect } from './AccountPicker';
import { accountIdFromTarget } from '../utils/paymentTarget';

const emptyForm = () => ({
  type: TYPES.SAIDA,
  description: '',
  amount: '',
  category: CATEGORIES[TYPES.SAIDA][0],
  date: todayISO(),
  paymentTarget: 'cash', // 'cash' (conta principal), 'acct:<id>' ou 'card:<id>'
  isRefund: false,       // estorno/reembolso: abate da fatura em vez de somar
  pendingChoice: null,   // conta a pagar: null = automático pela data; true/false = escolhido
  isRecurring: false,
  recurrenceType: 'installment',
  installments: 2
});

export default function TransactionForm({
  cards, accounts = [], addTransactions, showToast,
  categories, customCategories, addCategory, removeCategory
}) {
  const [formData, setFormData] = useState(emptyForm());
  const [smartInput, setSmartInput] = useState("");
  const [isSmartFilling, setIsSmartFilling] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showCategoryManager, setShowCategoryManager] = useState(false);

  const selectedCard = useMemo(() => {
    if (!formData.paymentTarget.startsWith('card:')) return null;
    return cards.find(c => c.id === formData.paymentTarget.slice(5)) || null;
  }, [formData.paymentTarget, cards]);

  const isCreditAvailable = formData.type === TYPES.SAIDA;
  // Fora das saídas o seletor só aparece se houver contas para escolher
  const showTarget = isCreditAvailable || accounts.length > 0;
  // Conta a pagar: só saída em dinheiro/débito/Pix
  const isBillForm = isCreditAvailable && !selectedCard;
  const isPendingChecked = formData.pendingChoice ?? (formData.date > todayISO());
  const firstInvoiceMonth = selectedCard && isCreditAvailable
    ? invoiceMonthForCard(formData.date, selectedCard)
    : null;

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    const inputValue = type === 'checkbox' ? checked : value;
    setFormData(prev => {
      const newData = { ...prev, [name]: inputValue };
      if (name === 'type') {
        newData.category = categories[inputValue][0];
        // Cartão só existe para saída; a conta escolhida continua valendo
        if (inputValue !== TYPES.SAIDA && prev.paymentTarget.startsWith('card:')) newData.paymentTarget = 'cash';
      }
      if (name === 'isPending') {
        newData.pendingChoice = inputValue;
        delete newData.isPending;
      }
      // Estorno só existe no cartão, e não se parcela: é um crédito único na fatura
      if (name === 'paymentTarget' && !inputValue.startsWith('card:')) newData.isRefund = false;
      if (name === 'isRefund' && inputValue) {
        newData.isRecurring = false;
        newData.installments = 2;
      }
      return newData;
    });
  };

  const handleSmartFill = async () => {
    if (!smartInput.trim()) return;
    setIsSmartFilling(true);
    try {
      const parsed = await smartFillTransaction(smartInput, categories);
      if (parsed) {
        const selectedType = parsed.type || TYPES.SAIDA;
        const validCategories = categories[selectedType] || categories[TYPES.SAIDA];
        const finalCategory = validCategories.includes(parsed.category) ? parsed.category : validCategories[0];
        setFormData(prev => ({
          ...prev,
          type: selectedType,
          category: finalCategory,
          amount: parsed.amount > 0 ? parsed.amount.toString() : "",
          description: parsed.description || ""
        }));
        setSmartInput("");
      }
    } catch (error) {
      console.error("Erro no preenchimento inteligente", error);
      showToast(`Erro na IA: ${error.message}`, "error");
    } finally {
      setIsSmartFilling(false);
    }
  };

  // Constrói a lista de transações (1 ou várias parcelas) a partir do formulário
  const buildTransactions = () => {
    const baseAmount = parseFloat(formData.amount);
    const isRec = formData.isRecurring && formData.installments > 1;
    const totalInst = isRec ? parseInt(formData.installments) : 1;
    const isInstallment = formData.recurrenceType === 'installment';
    const isCredit = !!selectedCard && isCreditAvailable;
    const groupId = totalInst > 1 ? crypto.randomUUID() : null;
    const accountId = isCredit ? null : accountIdFromTarget(formData.paymentTarget, accounts);
    const isBillTx = formData.type === TYPES.SAIDA && !isCredit;
    const hoje = todayISO();

    const txs = [];
    let remainingAmount = baseAmount;
    const [year, month, day] = formData.date.split('-').map(Number);

    for (let i = 0; i < totalInst; i++) {
      let txAmount = baseAmount;
      if (isRec && isInstallment) {
        if (i === totalInst - 1) {
          txAmount = parseFloat(remainingAmount.toFixed(2));
        } else {
          txAmount = parseFloat((baseAmount / totalInst).toFixed(2));
          remainingAmount = parseFloat((remainingAmount - txAmount).toFixed(2));
        }
      }

      // Data da transação:
      // - Dinheiro/Débito: avança um mês por parcela
      // - Crédito parcelado: mantém a data da compra (as parcelas caem nas faturas seguintes)
      // - Crédito fixo mensal (assinatura): avança um mês por cobrança
      let txDate = formData.date;
      const advanceDate = !isCredit || !isInstallment;
      if (advanceDate && i > 0) {
        let y = year;
        let m = month + i;
        while (m > 12) { m -= 12; y++; }
        const daysInMonth = new Date(y, m, 0).getDate();
        const d = Math.min(day, daysInMonth);
        txDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }

      const tx = {
        id: crypto.randomUUID(),
        type: formData.type,
        description: isRec ? `${formData.description} (${i + 1}/${totalInst})` : formData.description,
        amount: txAmount,
        category: formData.category,
        date: txDate,
        paymentMethod: isCredit ? PAYMENT_METHODS.CREDIT : PAYMENT_METHODS.CASH,
        cardId: isCredit ? selectedCard.id : null,
        invoiceMonth: null,
        groupId,
        // Guardado para que a detecção de assinaturas saiba distinguir uma cobrança
        // fixa mensal de um parcelamento — olhando só valores, os dois são idênticos.
        recurrenceType: isRec ? formData.recurrenceType : null,
        isInvoicePayment: false,
        isRefund: isCredit && !!formData.isRefund,
        accountId,
        // Conta a pagar: a primeira segue o que o usuário marcou; as seguintes de um
        // lançamento repetido nascem pendentes se ainda não chegaram (ver utils/bills.js).
        isPending: isBillTx && (i === 0 ? isPendingChecked : (isPendingChecked || txDate > hoje)),
        paidDate: null,
        createdAt: new Date().toISOString()
      };

      if (isCredit) {
        tx.invoiceMonth = isInstallment
          ? addMonthsToYM(invoiceMonthForCard(formData.date, selectedCard), i)
          : invoiceMonthForCard(txDate, selectedCard);
      }

      txs.push(tx);
    }
    return txs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.description || !formData.amount || !formData.date) return;
    setIsSaving(true);
    try {
      const txs = buildTransactions();
      await addTransactions(txs);
      showToast(
        txs.length > 1 ? `${txs.length} lançamentos adicionados!` : 'Lançamento adicionado!',
        'success'
      );
      setFormData(prev => ({
        ...prev,
        description: '',
        amount: '',
        isRefund: false,
        pendingChoice: null,
        isRecurring: false,
        installments: 2
      }));
    } catch (error) {
      console.error("Erro ao salvar lançamento:", error);
      showToast('Erro ao salvar. Tente novamente.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = "p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500";

  return (
    <>
      {/* Preenchimento Inteligente */}
      <div className="bg-gradient-to-r from-emerald-50 to-teal-50 p-6 rounded-2xl shadow-sm border border-emerald-100 print:hidden">
        <h3 className="text-sm font-bold text-emerald-800 mb-3 flex items-center gap-2">
          <Sparkles size={16} className="text-emerald-500" />
          Preenchimento Inteligente
        </h3>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={smartInput}
            onFocus={warmupAI}
            onChange={(e) => { setSmartInput(e.target.value); warmupAI(); }}
            placeholder="Ex: Gastei 250 no Supermercado hoje... ou Paguei a internet 150"
            className="flex-1 p-3 bg-white border border-emerald-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
            onKeyDown={(e) => e.key === 'Enter' && handleSmartFill()}
          />
          <button
            onClick={handleSmartFill}
            disabled={isSmartFilling || !smartInput.trim()}
            className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-medium py-3 px-6 rounded-xl transition-colors shadow-sm flex items-center gap-2 justify-center"
          >
            {isSmartFilling ? <Loader2 size={18} className="animate-spin" /> : 'Mágica ✨'}
          </button>
        </div>
        <p className="text-xs text-emerald-600 mt-2">
          Descreva a despesa com as suas palavras e a Inteligência Artificial preencherá o formulário.
        </p>
      </div>

      {/* Formulário */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 print:hidden">
        <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
          <PlusCircle className="text-emerald-500" />
          Novo Lançamento
        </h3>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">

          {/* Linha 1: Data / Tipo / Forma de Pagamento / Valor */}
          <div className="flex flex-col gap-1.5 lg:col-span-2">
            <label className="text-sm font-medium text-slate-600">Data</label>
            <input type="date" name="date" required value={formData.date} onChange={handleInputChange} className={inputClass} />
          </div>

          <div className={`flex flex-col gap-1.5 ${showTarget ? 'lg:col-span-3' : 'lg:col-span-5'}`}>
            <label className="text-sm font-medium text-slate-600">Tipo</label>
            <select name="type" value={formData.type} onChange={handleInputChange} className={inputClass}>
              <option value={TYPES.ENTRADA}>Entrada</option>
              <option value={TYPES.SAIDA}>Saída</option>
              <option value={TYPES.INVESTIMENTO}>Investimento</option>
              <option value={TYPES.RESGATE}>Resgate de Investimento</option>
            </select>
          </div>

          {showTarget && (
            <div className="flex flex-col gap-1.5 lg:col-span-4">
              <label className="text-sm font-medium text-slate-600">
                {isCreditAvailable ? 'Forma de Pagamento' : formData.type === TYPES.INVESTIMENTO ? 'Sai da conta' : 'Entra na conta'}
              </label>
              <PaymentTargetSelect
                accounts={accounts}
                cards={cards}
                allowCards={isCreditAvailable}
                value={formData.paymentTarget}
                onChange={handleInputChange}
                className={inputClass}
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5 lg:col-span-3">
            <label className="text-sm font-medium text-slate-600">Valor</label>
            <input
              type="number" name="amount" step="0.01" min="0" required placeholder="0,00"
              value={formData.amount} onChange={handleInputChange} className={inputClass}
            />
          </div>

          {/* Linha 2: Categoria / Descrição */}
          <div className="flex flex-col gap-1.5 lg:col-span-4">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-slate-600">Categoria</label>
              <button
                type="button"
                onClick={() => setShowCategoryManager(true)}
                className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 hover:text-emerald-700"
                title="Adicionar ou remover categorias"
              >
                <Settings2 size={12} />
                Gerenciar
              </button>
            </div>
            <select name="category" value={formData.category} onChange={handleInputChange} className={inputClass}>
              {categories[formData.type].map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5 lg:col-span-8">
            <label className="text-sm font-medium text-slate-600">Descrição</label>
            <input
              type="text" name="description" required placeholder="Ex: Conta de Luz"
              value={formData.description} onChange={handleInputChange} className={inputClass}
            />
          </div>

          {selectedCard && isCreditAvailable && (
            <div className="md:col-span-2 lg:col-span-12 flex items-start gap-2">
              <input
                type="checkbox" id="isRefund" name="isRefund"
                checked={formData.isRefund} onChange={handleInputChange}
                className="w-4 h-4 mt-0.5 text-emerald-600 bg-slate-100 border-slate-300 rounded focus:ring-emerald-500 cursor-pointer"
              />
              <label htmlFor="isRefund" className="text-sm text-slate-700 cursor-pointer">
                <span className="font-medium">Estorno, reembolso ou cashback</span>
                <span className="text-slate-400"> — abate da fatura em vez de somar. Use a mesma categoria da compra original para que o gasto se anule.</span>
              </label>
            </div>
          )}

          {isBillForm && (
            <div className="md:col-span-2 lg:col-span-12 flex items-start gap-2">
              <input
                type="checkbox" id="isPending" name="isPending"
                checked={isPendingChecked} onChange={handleInputChange}
                className="w-4 h-4 mt-0.5 text-amber-600 bg-slate-100 border-slate-300 rounded focus:ring-amber-500 cursor-pointer"
              />
              <label htmlFor="isPending" className="text-sm text-slate-700 cursor-pointer">
                <span className="font-medium">Ainda não paguei (conta a pagar)</span>
                <span className="text-slate-400"> — fica em "Contas a Vencer" até você marcar como paga e não desconta do saldo da conta antes disso.{formData.isRecurring ? ' Nas repetições, os meses que ainda não chegaram ficam sempre a pagar.' : ''}</span>
              </label>
            </div>
          )}

          {firstInvoiceMonth && (
            <div className={`md:col-span-2 lg:col-span-12 flex items-center gap-2 text-sm border rounded-xl px-4 py-2.5 ${formData.isRefund ? 'text-emerald-700 bg-emerald-50 border-emerald-100' : 'text-violet-700 bg-violet-50 border-violet-100'}`}>
              {formData.isRefund ? <Undo2 size={16} /> : <CreditCard size={16} />}
              {formData.isRefund
                ? <>Este estorno vai <strong>abater</strong> da fatura de <strong>{formatMonthYear(firstInvoiceMonth)}</strong> do cartão {selectedCard.name}.</>
                : formData.isRecurring && formData.recurrenceType === 'installment' && formData.installments > 1
                  ? <>Parcelas a partir da fatura de <strong>{formatMonthYear(firstInvoiceMonth)}</strong> do cartão {selectedCard.name} (fecha dia {selectedCard.closingDay}).</>
                  : <>Esta compra entrará na fatura de <strong>{formatMonthYear(firstInvoiceMonth)}</strong> do cartão {selectedCard.name} (fecha dia {selectedCard.closingDay}).</>}
            </div>
          )}

          {!formData.isRefund && (
            <div className="md:col-span-2 lg:col-span-12 flex items-center gap-2 mt-2 pt-2 border-t border-slate-100">
              <input
                type="checkbox" id="isRecurring" name="isRecurring"
                checked={formData.isRecurring} onChange={handleInputChange}
                className="w-4 h-4 text-emerald-600 bg-slate-100 border-slate-300 rounded focus:ring-emerald-500 cursor-pointer"
              />
              <label htmlFor="isRecurring" className="text-sm font-medium text-slate-700 cursor-pointer">
                Lançamento Recorrente ou Parcelado
              </label>
            </div>
          )}

          {formData.isRecurring && !formData.isRefund && (
            <>
              <div className="flex flex-col gap-1.5 lg:col-span-8">
                <label className="text-sm font-medium text-slate-600">Tipo de Repetição</label>
                <select name="recurrenceType" value={formData.recurrenceType} onChange={handleInputChange} className={inputClass}>
                  <option value="installment">Parcelado (Divide o valor total informado)</option>
                  <option value="fixed">Fixo Mensal (Repete o valor todos os meses)</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5 lg:col-span-4">
                <label className="text-sm font-medium text-slate-600">Quantidade de Meses</label>
                <input
                  type="number" name="installments" min="2" max="120"
                  value={formData.installments} onChange={handleInputChange} className={inputClass}
                />
              </div>
            </>
          )}

          <div className="md:col-span-2 lg:col-span-12 flex justify-end mt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-medium py-2.5 px-6 rounded-xl transition-colors shadow-sm flex items-center gap-2"
            >
              {isSaving && <Loader2 size={16} className="animate-spin" />}
              Adicionar Lançamento
            </button>
          </div>
        </form>
      </div>

      {showCategoryManager && (
        <CategoryManagerModal
          initialType={formData.type}
          customCategories={customCategories}
          addCategory={addCategory}
          removeCategory={removeCategory}
          onClose={() => setShowCategoryManager(false)}
          showToast={showToast}
        />
      )}
    </>
  );
}
