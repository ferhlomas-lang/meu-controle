import { useState, useMemo } from 'react';
import { ArrowUpCircle, ArrowDownCircle, PiggyBank, Search, Pencil, Trash2, CreditCard, CheckCircle2 } from 'lucide-react';
import { TYPES, PAYMENT_METHODS } from '../constants';
import { formatCurrency, formatDate, formatMonthYear, todayISO } from '../utils/format';
import { billStatus } from '../utils/bills';
import { resolveAccountId } from '../utils/accounts';

const TYPE_LABELS = {
  [TYPES.ENTRADA]: 'Entrada',
  [TYPES.SAIDA]: 'Saída',
  [TYPES.INVESTIMENTO]: 'Investimento',
  [TYPES.RESGATE]: 'Resgate'
};

export default function TransactionTable({ transactions, cards, accounts = [], currentMonthYear, onEdit, onDelete, onPayBill }) {
  const [monthScope, setMonthScope] = useState('current'); // 'current' | 'all'
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');

  const cardById = useMemo(() => Object.fromEntries(cards.map(c => [c.id, c])), [cards]);
  const accountById = useMemo(() => Object.fromEntries(accounts.map(a => [a.id, a])), [accounts]);
  const hoje = todayISO();

  const filtered = useMemo(() => {
    return transactions.filter(t => {
      // "A pagar" mostra as pendentes de qualquer mês, para nenhuma atrasada ficar escondida
      if (typeFilter === 'pending') {
        if (billStatus(t, hoje) === 'paga') return false;
      } else {
        if (monthScope === 'current' && !t.date?.startsWith(currentMonthYear)) return false;
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const cardName = t.cardId ? (cardById[t.cardId]?.name || '') : '';
        if (!`${t.description} ${t.category} ${cardName}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [transactions, monthScope, typeFilter, search, currentMonthYear, cardById, hoje]);

  const filteredTotal = useMemo(() => filtered.reduce((acc, t) => {
    if (t.type === TYPES.ENTRADA || t.type === TYPES.RESGATE) return acc + t.amount;
    return acc - t.amount;
  }, 0), [filtered]);

  const inputClass = "p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm";

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      <div className="p-6 border-b border-slate-100 flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-800">Histórico de Transações</h3>
          <p className="text-xs text-slate-400 mt-0.5">{filtered.length} registro(s) · Saldo do filtro: {formatCurrency(filteredTotal)}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 print:hidden">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar descrição, categoria..."
              className={`${inputClass} pl-9 w-full sm:w-56`}
            />
          </div>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={inputClass}>
            <option value="all">Todos os tipos</option>
            <option value={TYPES.ENTRADA}>Entradas</option>
            <option value={TYPES.SAIDA}>Saídas</option>
            <option value={TYPES.INVESTIMENTO}>Investimentos</option>
            <option value={TYPES.RESGATE}>Resgates</option>
            <option value="pending">Contas a pagar (todas)</option>
          </select>
          <select value={monthScope} onChange={(e) => setMonthScope(e.target.value)} className={inputClass}>
            <option value="current">Mês filtrado ({formatMonthYear(currentMonthYear)})</option>
            <option value="all">Todos os meses</option>
          </select>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-sm border-b border-slate-100">
              <th className="p-4 font-medium">Data</th>
              <th className="p-4 font-medium">Descrição</th>
              <th className="p-4 font-medium">Categoria</th>
              <th className="p-4 font-medium">Tipo</th>
              <th className="p-4 font-medium">Pagamento</th>
              <th className="p-4 font-medium text-right">Valor</th>
              <th className="p-4 font-medium text-center print:hidden">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan="7" className="p-8 text-center text-slate-500">
                  Nenhuma transação encontrada com os filtros atuais.
                </td>
              </tr>
            ) : (
              filtered.map(tx => {
                const card = tx.cardId ? cardById[tx.cardId] : null;
                const isCredit = tx.paymentMethod === PAYMENT_METHODS.CREDIT;
                const status = billStatus(tx, hoje);
                const account = !isCredit && accounts.length ? accountById[resolveAccountId(tx, accounts)] : null;
                return (
                  <tr key={tx.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                    <td className="p-4 text-sm text-slate-600 whitespace-nowrap">{formatDate(tx.date)}</td>
                    <td className="p-4 text-sm font-medium text-slate-800">
                      {tx.description}
                      {tx.isRefund && (
                        <span className="ml-2 px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full text-[11px] font-medium align-middle">estorno</span>
                      )}
                      {status === 'pendente' && (
                        <span className="ml-2 px-2 py-0.5 bg-amber-50 text-amber-700 rounded-full text-[11px] font-medium align-middle">a pagar</span>
                      )}
                      {status === 'atrasada' && (
                        <span className="ml-2 px-2 py-0.5 bg-red-50 text-red-700 rounded-full text-[11px] font-medium align-middle">atrasada</span>
                      )}
                    </td>
                    <td className="p-4 text-sm text-slate-500">
                      <span className="px-2.5 py-1 bg-slate-100 rounded-full text-xs">{tx.category}</span>
                    </td>
                    <td className="p-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium
                        ${tx.type === TYPES.ENTRADA ? 'bg-emerald-100 text-emerald-700' :
                          tx.type === TYPES.SAIDA ? 'bg-red-100 text-red-700' :
                          tx.type === TYPES.INVESTIMENTO ? 'bg-blue-100 text-blue-700' :
                          'bg-amber-100 text-amber-700'}`}
                      >
                        {tx.type === TYPES.ENTRADA ? <ArrowUpCircle size={14}/> :
                         tx.type === TYPES.SAIDA ? <ArrowDownCircle size={14}/> :
                         tx.type === TYPES.INVESTIMENTO ? <PiggyBank size={14}/> :
                         <ArrowUpCircle size={14} className="rotate-45" />}
                        {TYPE_LABELS[tx.type] || tx.type}
                      </span>
                    </td>
                    <td className="p-4 text-sm text-slate-500 whitespace-nowrap">
                      {isCredit ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-violet-50 text-violet-700 rounded-full text-xs font-medium">
                          <CreditCard size={12} />
                          {card ? card.name : 'Cartão'}
                          {tx.invoiceMonth && <span className="text-violet-400">· Fat. {formatMonthYear(tx.invoiceMonth)}</span>}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">{account ? account.name : 'Dinheiro/Débito'}</span>
                      )}
                    </td>
                    <td className={`p-4 text-sm font-bold text-right whitespace-nowrap
                      ${tx.isRefund ? 'text-emerald-600' :
                        tx.type === TYPES.ENTRADA || tx.type === TYPES.RESGATE ? 'text-emerald-600' :
                        tx.type === TYPES.SAIDA ? 'text-red-600' :
                        'text-blue-600'}`}
                    >
                      {tx.isRefund ? '+' : (tx.type === TYPES.SAIDA || tx.type === TYPES.INVESTIMENTO ? '-' : '+')}{formatCurrency(tx.amount)}
                    </td>
                    <td className="p-4 text-center print:hidden">
                      <div className="flex items-center justify-center gap-1">
                        {status !== 'paga' && onPayBill && (
                          <button
                            onClick={() => onPayBill(tx)}
                            className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                            title="Marcar como paga"
                          >
                            <CheckCircle2 size={16} />
                          </button>
                        )}
                        <button
                          onClick={() => onEdit(tx)}
                          className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                          title="Editar"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => onDelete(tx)}
                          className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          title="Excluir"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
