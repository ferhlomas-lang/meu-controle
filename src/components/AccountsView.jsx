import { useState, useMemo } from 'react';
import {
  Landmark, PlusCircle, Pencil, Trash2, X, Loader2, ArrowRightLeft, Star, Wallet, PiggyBank, Building2
} from 'lucide-react';
import { CARD_COLORS } from '../constants';
import { formatCurrency, formatDate, todayISO } from '../utils/format';
import { accountBalances, defaultAccount } from '../utils/accounts';
import AccountsSummary from './AccountsSummary';

const ACCOUNT_KINDS = [
  { id: 'corrente', label: 'Conta corrente', icon: Building2 },
  { id: 'poupanca', label: 'Poupança', icon: PiggyBank },
  { id: 'carteira', label: 'Dinheiro na carteira', icon: Wallet },
  { id: 'outra', label: 'Outra', icon: Landmark }
];
const kindOf = (id) => ACCOUNT_KINDS.find(k => k.id === id) || ACCOUNT_KINDS[0];
const getColor = (id) => CARD_COLORS.find(c => c.id === id) || CARD_COLORS[2];

const inputClass = "p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 w-full";

function Moldura({ titulo, onClose, children }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50 print:hidden" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-slate-800">{titulo}</h3>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function AccountFormModal({ account, isFirst, onSave, onClose, showToast }) {
  const [form, setForm] = useState(account ? {
    name: account.name,
    kind: account.kind || 'corrente',
    initialBalance: (account.initialBalance ?? 0).toString(),
    balanceDate: account.balanceDate || todayISO(),
    color: account.color || 'blue',
    isDefault: !!account.isDefault
  } : {
    name: '', kind: 'corrente', initialBalance: '', balanceDate: todayISO(), color: 'blue', isDefault: isFirst
  });
  const [isSaving, setIsSaving] = useState(false);

  const set = (campo) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm(prev => ({ ...prev, [campo]: v }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setIsSaving(true);
    try {
      await onSave({
        ...(account ? { id: account.id } : {}),
        name: form.name.trim(),
        kind: form.kind,
        initialBalance: parseFloat(form.initialBalance) || 0,
        balanceDate: form.balanceDate,
        color: form.color,
        isDefault: isFirst || !!form.isDefault
      });
      showToast(account ? 'Conta atualizada!' : 'Conta criada!', 'success');
      onClose();
    } catch (error) {
      console.error('Erro ao salvar conta:', error);
      showToast('Erro ao salvar a conta.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Moldura titulo={account ? 'Editar conta' : 'Nova conta'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-slate-600">Nome</label>
          <input required autoFocus maxLength={60} value={form.name} onChange={set('name')} placeholder="Ex.: Itaú, Nubank, Carteira" className={inputClass} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-slate-600">Tipo</label>
          <select value={form.kind} onChange={set('kind')} className={inputClass}>
            {ACCOUNT_KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Saldo</label>
            <input type="number" step="0.01" required value={form.initialBalance} onChange={set('initialBalance')} placeholder="0,00" className={inputClass} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">No fim do dia</label>
            <input type="date" required value={form.balanceDate} onChange={set('balanceDate')} className={inputClass} />
          </div>
        </div>
        <p className="text-xs text-slate-500 bg-sky-50 border border-sky-100 rounded-lg px-3 py-2 -mt-1">
          Copie o saldo do extrato do banco. O app soma a partir dele só o que tiver data
          <strong> depois</strong> deste dia. Se um dia o saldo do app não bater com o do banco,
          volte aqui e informe o saldo do extrato com a data de hoje.
        </p>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-slate-600">Cor</label>
          <div className="flex gap-2">
            {CARD_COLORS.map(c => (
              <button
                key={c.id} type="button" title={c.label}
                onClick={() => setForm(prev => ({ ...prev, color: c.id }))}
                className={`w-8 h-8 rounded-full border-2 ${form.color === c.id ? 'border-slate-800 scale-110' : 'border-transparent'}`}
                style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})` }}
              />
            ))}
          </div>
        </div>

        {!isFirst && (
          <label className="flex items-start gap-2 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" checked={form.isDefault} onChange={set('isDefault')} className="w-4 h-4 mt-0.5 rounded" />
            <span>
              <span className="font-medium">Conta principal</span>
              <span className="text-slate-400"> — já vem escolhida nos lançamentos e recebe os lançamentos antigos, de antes de existirem contas.</span>
            </span>
          </label>
        )}

        <div className="flex justify-end gap-3 mt-1">
          <button type="button" onClick={onClose} className="py-2.5 px-5 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-50">Cancelar</button>
          <button type="submit" disabled={isSaving} className="bg-sky-600 hover:bg-sky-700 disabled:bg-sky-300 text-white font-medium py-2.5 px-6 rounded-xl shadow-sm flex items-center gap-2">
            {isSaving && <Loader2 size={16} className="animate-spin" />}
            Salvar
          </button>
        </div>
      </form>
    </Moldura>
  );
}

function TransferModal({ accounts, saldos, onSave, onClose, showToast }) {
  const principal = defaultAccount(accounts);
  const outra = accounts.find(a => a.id !== principal.id);
  const [form, setForm] = useState({
    fromAccountId: principal.id, toAccountId: outra?.id || '', amount: '', date: todayISO(), description: ''
  });
  const [isSaving, setIsSaving] = useState(false);
  const set = (campo) => (e) => setForm(prev => ({ ...prev, [campo]: e.target.value }));
  const mesmaConta = form.fromAccountId === form.toAccountId;
  const valor = parseFloat(form.amount) || 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mesmaConta || valor <= 0) return;
    setIsSaving(true);
    try {
      await onSave({
        fromAccountId: form.fromAccountId,
        toAccountId: form.toAccountId,
        amount: valor,
        date: form.date,
        description: form.description.trim(),
        createdAt: new Date().toISOString()
      });
      showToast('Transferência registrada!', 'success');
      onClose();
    } catch (error) {
      console.error('Erro ao salvar transferência:', error);
      showToast('Erro ao registrar a transferência.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const opcoes = accounts.map(a => (
    <option key={a.id} value={a.id}>{a.name} ({formatCurrency(saldos.get(a.id) || 0)})</option>
  ));

  return (
    <Moldura titulo="Transferir entre contas" onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">De</label>
            <select value={form.fromAccountId} onChange={set('fromAccountId')} className={inputClass}>{opcoes}</select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Para</label>
            <select value={form.toAccountId} onChange={set('toAccountId')} className={inputClass}>{opcoes}</select>
          </div>
        </div>
        {mesmaConta && <p className="text-xs text-red-600 -mt-2">Escolha duas contas diferentes.</p>}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Valor</label>
            <input type="number" step="0.01" min="0.01" required autoFocus value={form.amount} onChange={set('amount')} placeholder="0,00" className={inputClass} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-600">Data</label>
            <input type="date" required value={form.date} onChange={set('date')} className={inputClass} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-slate-600">Descrição (opcional)</label>
          <input maxLength={120} value={form.description} onChange={set('description')} placeholder="Ex.: Guardar para a reserva" className={inputClass} />
        </div>
        <p className="text-xs text-slate-400 -mt-1">Transferência entre suas contas não conta como entrada nem como saída nos relatórios.</p>
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="py-2.5 px-5 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-50">Cancelar</button>
          <button type="submit" disabled={isSaving || mesmaConta || valor <= 0} className="bg-sky-600 hover:bg-sky-700 disabled:bg-sky-300 text-white font-medium py-2.5 px-6 rounded-xl shadow-sm flex items-center gap-2">
            {isSaving && <Loader2 size={16} className="animate-spin" />}
            Transferir
          </button>
        </div>
      </form>
    </Moldura>
  );
}

export default function AccountsView({
  accounts, transfers, transactions, cards,
  saveAccount, deleteAccount, saveTransfer, deleteTransfer,
  showToast, requestConfirm
}) {
  const [accountModal, setAccountModal] = useState(null); // null | 'new' | conta
  const [showTransfer, setShowTransfer] = useState(false);

  const saldos = useMemo(
    () => accountBalances(accounts, transactions, transfers),
    [accounts, transactions, transfers]
  );
  const principal = defaultAccount(accounts);
  const nomeDaConta = (id) => accounts.find(a => a.id === id)?.name || 'conta excluída';

  const handleDelete = (account) => {
    if (account.id === principal?.id && accounts.length > 1) {
      showToast('Marque outra conta como principal antes de excluir esta.', 'info');
      return;
    }
    const qtd = transactions.filter(t => t.accountId === account.id).length;
    requestConfirm({
      title: `Excluir a conta ${account.name}?`,
      message: qtd > 0
        ? `Os ${qtd} lançamento(s) feitos nesta conta NÃO serão apagados: passam a contar na conta principal.`
        : 'Esta ação não pode ser desfeita.',
      options: [{ label: 'Excluir conta', value: 'delete', style: 'danger' }],
      onSelect: async () => {
        try {
          await deleteAccount(account.id);
          showToast('Conta excluída.', 'success');
        } catch {
          showToast('Erro ao excluir a conta.', 'error');
        }
      }
    });
  };

  const handleDeleteTransfer = (t) => {
    requestConfirm({
      title: 'Excluir transferência?',
      message: `${formatCurrency(t.amount)} de ${nomeDaConta(t.fromAccountId)} para ${nomeDaConta(t.toAccountId)} em ${formatDate(t.date)}.`,
      options: [{ label: 'Excluir', value: 'delete', style: 'danger' }],
      onSelect: async () => {
        try {
          await deleteTransfer(t.id);
          showToast('Transferência excluída.', 'success');
        } catch {
          showToast('Erro ao excluir.', 'error');
        }
      }
    });
  };

  return (
    <div className="space-y-6">
      <AccountsSummary accounts={accounts} transactions={transactions} transfers={transfers} cards={cards} />

      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Landmark className="text-sky-600" />
            Minhas Contas
          </h3>
          <div className="flex gap-2 print:hidden">
            {accounts.length >= 2 && (
              <button onClick={() => setShowTransfer(true)} className="bg-white border border-sky-200 text-sky-700 hover:bg-sky-50 text-sm font-medium py-2 px-4 rounded-xl flex items-center gap-2">
                <ArrowRightLeft size={16} /> Transferir
              </button>
            )}
            <button onClick={() => setAccountModal('new')} className="bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium py-2 px-4 rounded-xl shadow-sm flex items-center gap-2">
              <PlusCircle size={16} /> Nova Conta
            </button>
          </div>
        </div>

        {accounts.length === 0 ? (
          <div className="text-center py-10 text-slate-500 max-w-lg mx-auto">
            <Landmark size={40} className="mx-auto mb-3 opacity-40" />
            <p className="text-sm font-medium">Nenhuma conta cadastrada ainda.</p>
            <p className="text-xs mt-2 text-slate-400">
              Cadastre suas contas (Itaú, Nubank, carteira…) com o saldo do extrato de hoje para ver quanto
              tem em cada uma e quanto deve sobrar no fim do mês. Seus lançamentos antigos passam a contar
              na primeira conta que você cadastrar — nada precisa ser refeito.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {accounts.map(a => {
              const cor = getColor(a.color);
              const Kind = kindOf(a.kind);
              const saldo = saldos.get(a.id) || 0;
              return (
                <div key={a.id} className="relative rounded-2xl p-5 text-white shadow-md overflow-hidden min-h-[140px] flex flex-col justify-between" style={{ background: `linear-gradient(135deg, ${cor.from}, ${cor.to})` }}>
                  <div className="absolute -right-4 -bottom-6 opacity-10 pointer-events-none"><Kind.icon size={110} /></div>
                  <div className="flex justify-between items-start relative z-10">
                    <div>
                      <p className="font-bold text-lg flex items-center gap-2">
                        {a.name}
                        {a.id === principal?.id && <Star size={14} className="fill-amber-300 text-amber-300" title="Conta principal" />}
                      </p>
                      <p className="text-[11px] text-white/70">{Kind.label}</p>
                    </div>
                    <div className="flex gap-1 print:hidden">
                      <button onClick={() => setAccountModal(a)} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/25" title="Editar ou corrigir saldo"><Pencil size={14} /></button>
                      <button onClick={() => handleDelete(a)} className="p-1.5 rounded-lg bg-white/10 hover:bg-red-500/60" title="Excluir"><Trash2 size={14} /></button>
                    </div>
                  </div>
                  <div className="relative z-10 mt-4">
                    <p className="text-[11px] text-white/70">Saldo hoje</p>
                    <p className={`text-2xl font-bold ${saldo < 0 ? 'text-red-200' : ''}`}>{formatCurrency(saldo)}</p>
                    <p className="text-[10px] text-white/60 mt-1">Partiu de {formatCurrency(a.initialBalance)} em {formatDate(a.balanceDate)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {transfers.length > 0 && (
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
            <ArrowRightLeft size={20} className="text-sky-600" /> Transferências
          </h3>
          <div className="divide-y divide-slate-100">
            {transfers.slice(0, 30).map(t => (
              <div key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-700 truncate">
                    {nomeDaConta(t.fromAccountId)} → {nomeDaConta(t.toAccountId)}
                    {t.description && <span className="text-slate-400 font-normal"> · {t.description}</span>}
                  </p>
                  <p className="text-[11px] text-slate-400">{formatDate(t.date)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-700 whitespace-nowrap">{formatCurrency(t.amount)}</span>
                  <button onClick={() => handleDeleteTransfer(t)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg print:hidden" title="Excluir">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {accountModal && (
        <AccountFormModal
          account={accountModal === 'new' ? null : accountModal}
          isFirst={accounts.length === 0 || (accounts.length === 1 && accountModal !== 'new')}
          onSave={saveAccount}
          onClose={() => setAccountModal(null)}
          showToast={showToast}
        />
      )}

      {showTransfer && (
        <TransferModal accounts={accounts} saldos={saldos} onSave={saveTransfer} onClose={() => setShowTransfer(false)} showToast={showToast} />
      )}
    </div>
  );
}
