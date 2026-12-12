import { useState, useRef, useCallback, useMemo } from 'react';
import { Loader2, FileText, FileSpreadsheet, RefreshCw, Receipt } from 'lucide-react';

import { TYPES, PAYMENT_METHODS } from './constants';
import { currentMonthISO, formatDate } from './utils/format';
import { MODELO_HEADERS, downloadText } from './utils/csv';
import { findMigratable, migrateCategory } from './utils/migration';
import { legacyFutureBills } from './utils/bills';
import { toWrites, COLECOES } from './utils/backup';
import { setDocsInBatches } from './utils/firestore';
import { getDbPath } from './firebase';
import { useAuth } from './hooks/useAuth';
import { useTransactions } from './hooks/useTransactions';
import { useCards } from './hooks/useCards';
import { useCategories } from './hooks/useCategories';
import { useBudgets } from './hooks/useBudgets';
import { useAccounts } from './hooks/useAccounts';

import Login from './components/Login';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import TransactionForm from './components/TransactionForm';
import TransactionTable from './components/TransactionTable';
import EditTransactionModal from './components/EditTransactionModal';
import CardsView from './components/CardsView';
import AccountsView from './components/AccountsView';
import PayBillModal from './components/PayBillModal';
import SettingsView from './components/SettingsView';
import Toast from './components/Toast';
import ConfirmDialog from './components/ConfirmDialog';

const TAB_TITLES = {
  dashboard: 'Visão Geral',
  transactions: 'Gestão de Lançamentos',
  accounts: 'Contas e Saldos',
  cards: 'Cartões e Faturas',
  settings: 'Configurações'
};

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [currentMonthYear, setCurrentMonthYear] = useState(currentMonthISO());

  const { user, loadingAuth, authError, loginGoogle, logout } = useAuth();
  const {
    transactions, addTransactions, updateTransaction,
    deleteTransaction, deleteGroup, deleteAllTransactions
  } = useTransactions(user);
  const { cards, saveCard, deleteCard, deleteAllCards } = useCards(user);
  const {
    customCategories, categoriesByType, addCategory, removeCategory, deleteAllCategories
  } = useCategories(user);
  const { budgets, saveBudget, deleteAllBudgets } = useBudgets(user);
  const {
    accounts, transfers, saveAccount, deleteAccount, saveTransfer, deleteTransfer, deleteAllAccounts
  } = useAccounts(user);

  // Lançamentos com categorias antigas (detalhadas) que podem ser convertidos
  const migratable = useMemo(() => findMigratable(transactions), [transactions]);
  // Saídas futuras lançadas antes de existir o status "a pagar"
  const futurasSemStatus = useMemo(() => legacyFutureBills(transactions), [transactions]);

  // Vem dos avisos do painel: abre a aba Cartões já no mês da fatura avisada
  const verFatura = useCallback((invoiceYM) => {
    if (invoiceYM) setCurrentMonthYear(invoiceYM);
    setActiveTab('cards');
  }, []);

  // --- Toast ---
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  // --- Diálogo de confirmação genérico ---
  const [confirmState, setConfirmState] = useState(null);
  const requestConfirm = useCallback(({ title, message, options, onSelect, requireText, danger }) => {
    setConfirmState({ title, message, options, onSelect, requireText, danger });
  }, []);

  // --- Edição ---
  const [editingTx, setEditingTx] = useState(null);

  // --- Pagamento de conta a pagar ---
  const [payingBill, setPayingBill] = useState(null);
  const handlePayBill = async ({ amount, paidDate, accountId }) => {
    try {
      await updateTransaction(payingBill.id, { amount, paidDate, accountId, isPending: false });
      showToast('Conta marcada como paga!', 'success');
      setPayingBill(null);
    } catch (error) {
      console.error('Erro ao pagar conta:', error);
      showToast('Erro ao registrar o pagamento.', 'error');
    }
  };

  // --- Saídas futuras antigas → contas a pagar ---
  const handleConvertFutureBills = () => {
    requestConfirm({
      title: 'Marcar saídas futuras como "a pagar"?',
      message: `${futurasSemStatus.length} saída(s) com data futura foram lançadas antes de existir o status de pagamento. ` +
        'Hoje elas contariam como pagas sozinhas quando a data chegasse. Marcando como "a pagar", ' +
        'elas aparecem em Contas a Vencer até você confirmar cada pagamento.',
      options: [
        { label: 'Marcar como a pagar', value: 'pending', style: 'primary' },
        { label: 'Deixar como estão (pagas na data)', value: 'paid', style: 'neutral' }
      ],
      onSelect: async (value) => {
        try {
          const updated = futurasSemStatus.map(t => ({ ...t, isPending: value === 'pending' }));
          for (let i = 0; i < updated.length; i += 400) {
            await addTransactions(updated.slice(i, i + 400));
          }
          showToast(value === 'pending' ? `${updated.length} conta(s) marcada(s) como a pagar.` : 'Pronto, nada mudou nas datas.', 'success');
        } catch (error) {
          console.error('Erro ao converter saídas futuras:', error);
          showToast('Erro ao atualizar os lançamentos.', 'error');
        }
      }
    });
  };

  // --- Restauração de backup completo ---
  const handleRestoreBackup = async (data, onProgress) => {
    const writes = toWrites(data);
    let total = 0;
    for (const { key, label } of COLECOES) {
      const docs = writes[key];
      if (docs.length === 0) continue;
      await setDocsInBatches(getDbPath(user.uid, key), docs, (feitos, de) =>
        onProgress(`Restaurando ${label}: ${feitos} de ${de}...`));
      total += docs.length;
    }
    return total;
  };

  // --- Exclusão com confirmação (e opção de grupo) ---
  const handleDeleteRequest = (tx) => {
    const isGroup = !!tx.groupId;
    requestConfirm({
      title: 'Excluir lançamento?',
      message: isGroup
        ? `"${tx.description}" faz parte de um lançamento parcelado/recorrente. O que deseja excluir?`
        : `"${tx.description}" será excluído permanentemente.`,
      options: isGroup
        ? [
            { label: 'Excluir apenas esta parcela', value: 'single', style: 'danger' },
            { label: 'Excluir todas as parcelas', value: 'group', style: 'danger' }
          ]
        : [{ label: 'Excluir', value: 'single', style: 'danger' }],
      onSelect: async (value) => {
        try {
          if (value === 'group') {
            const count = await deleteGroup(tx.groupId);
            showToast(`${count} parcelas excluídas.`, 'success');
          } else {
            await deleteTransaction(tx.id);
            showToast('Lançamento excluído.', 'success');
          }
        } catch (error) {
          console.error("Erro ao apagar:", error);
          showToast('Erro ao excluir. Tente novamente.', 'error');
        }
      }
    });
  };

  // --- Migração de categorias antigas ---
  const handleMigrate = () => {
    requestConfirm({
      title: 'Converter categorias antigas?',
      message: `${migratable.length} lançamento(s) usam categorias detalhadas antigas (ex.: "Alimentação - Supermercado"). Eles serão convertidos para as novas categorias objetivas (ex.: "Alimentação"). As descrições não mudam.`,
      options: [{ label: 'Converter agora', value: 'go', style: 'primary' }],
      onSelect: async () => {
        try {
          const updated = migratable.map(t => ({ ...t, category: migrateCategory(t) }));
          for (let i = 0; i < updated.length; i += 400) {
            await addTransactions(updated.slice(i, i + 400));
          }
          showToast(`${updated.length} lançamento(s) convertido(s)!`, 'success');
        } catch (error) {
          console.error("Erro na migração:", error);
          showToast('Erro ao converter as categorias.', 'error');
        }
      }
    });
  };

  // --- Login ---
  const handleGoogleLogin = async () => {
    try {
      await loginGoogle();
    } catch (error) {
      console.error("Erro ao iniciar sessão com o Google:", error);
      showToast('Erro no login Google. Verifique a configuração do Firebase.', 'error');
    }
  };

  // --- Exportação CSV ---
  // Usa exatamente as mesmas colunas da importação, para que o arquivo exportado
  // possa ser editado no Excel e trazido de volta sem precisar de ajustes.
  const handleExportCSV = () => {
    const cardById = Object.fromEntries(cards.map(c => [c.id, c]));
    const aspas = (v) => `"${(v ?? '').toString().replace(/"/g, '""')}"`;

    const rows = transactions.map(t => {
      const val = (t.amount ?? 0).toFixed(2).replace('.', ',');
      const isCredit = t.paymentMethod === PAYMENT_METHODS.CREDIT;
      const payment = isCredit ? 'Cartão' : 'Dinheiro';
      const cardName = t.cardId ? (cardById[t.cardId]?.name || '') : '';
      return [
        formatDate(t.date),          // dia/mês/ano, igual ao modelo
        aspas(t.description),
        aspas(t.category),
        t.type,
        payment,
        aspas(cardName),
        val
      ].join(';');
    });

    const conteudo = [MODELO_HEADERS.join(';'), ...rows].join('\n');
    downloadText('meus_lancamentos.csv', conteudo);
  };

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-slate-500">
        <Loader2 size={40} className="animate-spin text-emerald-500 mb-4" />
        <p className="font-medium">Conectando à sua conta segura...</p>
      </div>
    );
  }

  if (!user) {
    return <Login onGoogleLogin={handleGoogleLogin} authError={authError} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans flex flex-col md:flex-row print:bg-white">
      <Sidebar activeTab={activeTab} onTabChange={setActiveTab} user={user} onLogout={logout} />

      <main className="flex-1 p-4 pb-28 md:p-8 md:pb-8 overflow-y-auto w-full max-w-7xl mx-auto print:p-0 print:w-full print:max-w-none">

        {/* Cabeçalho: filtro de mês e exportação */}
        <div className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-2xl shadow-sm border border-slate-100 print:hidden">
          <h2 className="text-2xl font-bold text-slate-800">{TAB_TITLES[activeTab]}</h2>
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2 border-r border-slate-200 pr-4">
              <button onClick={handleExportCSV} className="p-2 text-slate-500 hover:text-emerald-600 bg-slate-50 hover:bg-emerald-50 rounded-lg transition-colors" title="Exportar Planilha (Excel/CSV)">
                <FileSpreadsheet size={20} />
              </button>
              <button onClick={() => window.print()} className="p-2 text-slate-500 hover:text-red-600 bg-slate-50 hover:bg-red-50 rounded-lg transition-colors" title="Exportar para PDF">
                <FileText size={20} />
              </button>
            </div>
            <div className="flex items-center gap-3">
              <label htmlFor="monthFilter" className="text-sm font-medium text-slate-500">Filtrar Mês:</label>
              <input
                type="month"
                id="monthFilter"
                value={currentMonthYear}
                onChange={(e) => e.target.value && setCurrentMonthYear(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:ring-emerald-500 focus:border-emerald-500 block p-2.5 outline-none"
              />
            </div>
          </div>
        </div>

        {activeTab === 'dashboard' && (
          <Dashboard
            transactions={transactions}
            currentMonthYear={currentMonthYear}
            cards={cards}
            budgets={budgets}
            saveBudget={saveBudget}
            saidaCategories={categoriesByType[TYPES.SAIDA]}
            showToast={showToast}
            onVerFaturas={verFatura}
            accounts={accounts}
            transfers={transfers}
            onVerContas={() => setActiveTab('accounts')}
            onPayBill={setPayingBill}
          />
        )}

        {activeTab === 'transactions' && (
          <div className="space-y-6">
            {migratable.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4 print:hidden">
                <p className="text-sm text-amber-800">
                  <strong>{migratable.length} lançamento(s)</strong> ainda usam categorias antigas detalhadas.
                  Converta para as novas categorias para unificar os gráficos e orçamentos.
                </p>
                <button
                  onClick={handleMigrate}
                  className="bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium py-2 px-4 rounded-xl transition-colors shadow-sm flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
                >
                  <RefreshCw size={14} />
                  Converter agora
                </button>
              </div>
            )}
            {futurasSemStatus.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-sky-50 border border-sky-200 rounded-2xl px-5 py-4 print:hidden">
                <p className="text-sm text-sky-800">
                  <strong>{futurasSemStatus.length} saída(s) com data futura</strong> foram lançadas antes de existir
                  o status "a pagar". Quer que elas apareçam como contas a pagar até você confirmar o pagamento?
                </p>
                <button
                  onClick={handleConvertFutureBills}
                  className="bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium py-2 px-4 rounded-xl transition-colors shadow-sm flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
                >
                  <Receipt size={14} />
                  Revisar
                </button>
              </div>
            )}
            <TransactionForm
              cards={cards}
              accounts={accounts}
              addTransactions={addTransactions}
              showToast={showToast}
              categories={categoriesByType}
              customCategories={customCategories}
              addCategory={addCategory}
              removeCategory={removeCategory}
            />
            <TransactionTable
              transactions={transactions}
              cards={cards}
              accounts={accounts}
              onPayBill={setPayingBill}
              currentMonthYear={currentMonthYear}
              onEdit={setEditingTx}
              onDelete={handleDeleteRequest}
            />
          </div>
        )}

        {activeTab === 'accounts' && (
          <AccountsView
            accounts={accounts}
            transfers={transfers}
            transactions={transactions}
            cards={cards}
            saveAccount={saveAccount}
            deleteAccount={deleteAccount}
            saveTransfer={saveTransfer}
            deleteTransfer={deleteTransfer}
            showToast={showToast}
            requestConfirm={requestConfirm}
          />
        )}

        {activeTab === 'cards' && (
          <CardsView
            cards={cards}
            accounts={accounts}
            saveCard={saveCard}
            deleteCard={deleteCard}
            transactions={transactions}
            addTransactions={addTransactions}
            deleteTransaction={deleteTransaction}
            currentMonthYear={currentMonthYear}
            showToast={showToast}
            requestConfirm={requestConfirm}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            cards={cards}
            categoriesByType={categoriesByType}
            customCategories={customCategories}
            addCategory={addCategory}
            removeCategory={removeCategory}
            transactions={transactions}
            budgets={budgets}
            accounts={accounts}
            transfers={transfers}
            addTransactions={addTransactions}
            deleteAllTransactions={deleteAllTransactions}
            deleteAllCards={deleteAllCards}
            deleteAllCategories={deleteAllCategories}
            deleteAllBudgets={deleteAllBudgets}
            deleteAllAccounts={deleteAllAccounts}
            onRestoreBackup={handleRestoreBackup}
            onExportCSV={handleExportCSV}
            showToast={showToast}
            requestConfirm={requestConfirm}
          />
        )}
      </main>

      {editingTx && (
        <EditTransactionModal
          tx={editingTx}
          cards={cards}
          accounts={accounts}
          categories={categoriesByType}
          onSave={updateTransaction}
          onClose={() => setEditingTx(null)}
          showToast={showToast}
        />
      )}

      {payingBill && (
        <PayBillModal
          key={payingBill.id}
          tx={payingBill}
          accounts={accounts}
          onConfirm={handlePayBill}
          onClose={() => setPayingBill(null)}
        />
      )}

      {/* Montado apenas quando há confirmação pendente: assim o campo de digitação
          da confirmação começa sempre vazio, sem precisar limpar no efeito. */}
      {confirmState && (
        <ConfirmDialog
          open
          title={confirmState.title}
          message={confirmState.message}
          requireText={confirmState.requireText}
          danger={confirmState.danger}
          options={confirmState.options || []}
          onSelect={(value) => {
            const fn = confirmState.onSelect;
            setConfirmState(null);
            if (fn) fn(value);
          }}
          onCancel={() => setConfirmState(null)}
        />
      )}

      <Toast toast={toast} />
    </div>
  );
}
