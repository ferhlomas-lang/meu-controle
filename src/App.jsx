import { useState, useRef, useCallback, useMemo } from 'react';
import { Loader2, FileText, FileSpreadsheet, RefreshCw } from 'lucide-react';

import { TYPES, PAYMENT_METHODS } from './constants';
import { currentMonthISO } from './utils/format';
import { findMigratable, migrateCategory } from './utils/migration';
import { useAuth } from './hooks/useAuth';
import { useTransactions } from './hooks/useTransactions';
import { useCards } from './hooks/useCards';
import { useCategories } from './hooks/useCategories';
import { useBudgets } from './hooks/useBudgets';

import Login from './components/Login';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import TransactionForm from './components/TransactionForm';
import TransactionTable from './components/TransactionTable';
import EditTransactionModal from './components/EditTransactionModal';
import CardsView from './components/CardsView';
import Toast from './components/Toast';
import ConfirmDialog from './components/ConfirmDialog';

const TAB_TITLES = {
  dashboard: 'Visão Geral',
  transactions: 'Gestão de Lançamentos',
  cards: 'Cartões e Faturas'
};

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [currentMonthYear, setCurrentMonthYear] = useState(currentMonthISO());

  const { user, loadingAuth, authError, loginGoogle, logout } = useAuth();
  const { transactions, addTransactions, updateTransaction, deleteTransaction, deleteGroup } = useTransactions(user);
  const { cards, saveCard, deleteCard } = useCards(user);
  const { customCategories, categoriesByType, addCategory, removeCategory } = useCategories(user);
  const { budgets, saveBudget } = useBudgets(user);

  // Lançamentos com categorias antigas (detalhadas) que podem ser convertidos
  const migratable = useMemo(() => findMigratable(transactions), [transactions]);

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
  const requestConfirm = useCallback(({ title, message, options, onSelect }) => {
    setConfirmState({ title, message, options, onSelect });
  }, []);

  // --- Edição ---
  const [editingTx, setEditingTx] = useState(null);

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
  const handleExportCSV = () => {
    const cardById = Object.fromEntries(cards.map(c => [c.id, c]));
    const headers = ["Data", "Descrição", "Categoria", "Tipo", "Forma de Pagamento", "Cartão", "Fatura", "Valor"];
    const rows = transactions.map(t => {
      const desc = `"${(t.description || '').replace(/"/g, '""')}"`;
      const val = (t.amount ?? 0).toString().replace('.', ',');
      const isCredit = t.paymentMethod === PAYMENT_METHODS.CREDIT;
      const payment = isCredit ? 'Cartão de Crédito' : 'Dinheiro/Débito';
      const cardName = t.cardId ? (cardById[t.cardId]?.name || '') : '';
      return `${t.date};${desc};"${t.category}";"${t.type}";"${payment}";"${cardName}";"${t.invoiceMonth || ''}";${val}`;
    });

    // O prefixo BOM garante que os acentos fiquem corretos no Excel
    const BOM = String.fromCharCode(0xFEFF);
    const csvContent = "data:text/csv;charset=utf-8," + BOM + headers.join(";") + "\n" + rows.join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", "meus_lancamentos.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-slate-500">
        <Loader2 size={40} className="animate-spin text-emerald-500 mb-4" />
        <p className="font-medium">A conectar à sua conta segura...</p>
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
            <TransactionForm
              cards={cards}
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
              currentMonthYear={currentMonthYear}
              onEdit={setEditingTx}
              onDelete={handleDeleteRequest}
            />
          </div>
        )}

        {activeTab === 'cards' && (
          <CardsView
            cards={cards}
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
      </main>

      {editingTx && (
        <EditTransactionModal
          tx={editingTx}
          cards={cards}
          categories={categoriesByType}
          onSave={updateTransaction}
          onClose={() => setEditingTx(null)}
          showToast={showToast}
        />
      )}

      <ConfirmDialog
        open={!!confirmState}
        title={confirmState?.title}
        message={confirmState?.message}
        options={confirmState?.options || []}
        onSelect={(value) => {
          const fn = confirmState?.onSelect;
          setConfirmState(null);
          if (fn) fn(value);
        }}
        onCancel={() => setConfirmState(null)}
      />

      <Toast toast={toast} />
    </div>
  );
}
