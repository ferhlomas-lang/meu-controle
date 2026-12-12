import { useState, useRef } from 'react';
import {
  Upload, Download, FileSpreadsheet, Trash2, Settings2, ShieldAlert, Loader2, DatabaseBackup, FileJson
} from 'lucide-react';
import { buildBackup, parseBackup, backupFileName, COLECOES } from '../utils/backup';
import { downloadText } from '../utils/csv';
import { todayISO, formatDate } from '../utils/format';
import ImportModal from './ImportModal';
import CategoryManagerModal from './CategoryManagerModal';

// Moldura branca reutilizada pelas seções. Fica fora do componente principal para
// não ser recriada a cada render (o que faria o React remontar o conteúdo).
const Cartao = ({ children }) => (
  <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-100">{children}</div>
);

export default function SettingsView({
  cards, categoriesByType, customCategories, addCategory, removeCategory,
  transactions, budgets, accounts = [], transfers = [], addTransactions,
  deleteAllTransactions, deleteAllCards, deleteAllCategories, deleteAllBudgets, deleteAllAccounts,
  onRestoreBackup, onExportCSV, showToast, requestConfirm
}) {
  const [mostrarImport, setMostrarImport] = useState(false);
  const [mostrarCategorias, setMostrarCategorias] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [restaurando, setRestaurando] = useState(null); // null | 'lendo' | texto de progresso
  const arquivoRef = useRef(null);

  const totalItens = transactions.length + cards.length + customCategories.length + budgets.length + accounts.length;

  // --- Backup completo ---
  const baixarBackup = () => {
    const backup = buildBackup({
      transactions, cards, accounts, transfers, budgets, categories: customCategories
    });
    downloadText(backupFileName(todayISO()), JSON.stringify(backup, null, 2), 'application/json');
    showToast('Backup baixado. Guarde o arquivo num lugar seguro (Google Drive, e-mail...).', 'success');
  };

  const escolherArquivo = () => arquivoRef.current?.click();

  const lerArquivo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!file) return;
    let lido;
    try {
      lido = parseBackup(await file.text());
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
    const linhas = COLECOES
      .filter(({ key }) => lido.contagem[key] > 0)
      .map(({ key, label }) => `• ${lido.contagem[key]} ${label}`)
      .join('\n');
    const quando = lido.exportedAt ? formatDate(lido.exportedAt.slice(0, 10)) : 'data desconhecida';
    requestConfirm({
      title: 'Restaurar este backup?',
      message:
        `Backup feito em ${quando}, com:\n\n${linhas || '• nada (arquivo vazio)'}\n\n` +
        'Cada item do arquivo é gravado pelo seu identificador: o que já existe com o mesmo ' +
        'identificador volta a ficar como estava no backup, e o que você criou depois e não está ' +
        'no arquivo continua aqui. Restaurar duas vezes não duplica nada.',
      options: [{ label: 'Restaurar agora', value: 'go', style: 'primary' }],
      onSelect: async () => {
        setRestaurando('Restaurando...');
        try {
          const total = await onRestoreBackup(lido.data, (msg) => setRestaurando(msg));
          showToast(`Backup restaurado: ${total} item(ns) gravado(s).`, 'success');
        } catch (err) {
          console.error('Erro ao restaurar backup:', err);
          showToast('Erro ao restaurar. Parte dos itens pode ter sido gravada; tente de novo — não duplica.', 'error');
        } finally {
          setRestaurando(null);
        }
      }
    });
  };

  // --- Exclusão geral, sempre com dupla confirmação ---
  const pedirExclusao = () => {
    if (totalItens === 0) {
      showToast('Não há nada para excluir.', 'info');
      return;
    }

    // 1ª confirmação: escolher o que apagar
    requestConfirm({
      title: 'Excluir dados',
      message:
        'Escolha o que deseja apagar. Esta ação não pode ser desfeita.\n\n' +
        `• ${transactions.length} lançamento(s)\n` +
        `• ${cards.length} cartão(ões)\n` +
        `• ${accounts.length} conta(s) e ${transfers.length} transferência(s)\n` +
        `• ${customCategories.length} categoria(s) personalizada(s)\n` +
        `• ${budgets.length} orçamento(s)`,
      options: [
        { label: 'Apagar apenas os lançamentos', value: 'transacoes', style: 'danger' },
        { label: 'Apagar TUDO', value: 'tudo', style: 'danger' }
      ],
      onSelect: (escopo) => confirmarExclusao(escopo)
    });
  };

  // 2ª confirmação: digitar EXCLUIR
  const confirmarExclusao = (escopo) => {
    const soTransacoes = escopo === 'transacoes';
    const oQue = soTransacoes
      ? `${transactions.length} lançamento(s)`
      : 'TODOS os seus dados (lançamentos, contas, transferências, cartões, categorias e orçamentos)';

    requestConfirm({
      title: 'Tem certeza absoluta?',
      danger: true,
      requireText: 'EXCLUIR',
      message:
        `Você está prestes a apagar ${oQue}.\n\n` +
        'Não existe botão de desfazer e os dados não podem ser recuperados. ' +
        'Se ainda não fez um backup, cancele agora e clique antes em "Baixar backup completo".',
      options: [
        { label: soTransacoes ? 'Sim, apagar os lançamentos' : 'Sim, apagar tudo', value: 'confirmado', style: 'danger' }
      ],
      onSelect: () => executarExclusao(soTransacoes)
    });
  };

  const executarExclusao = async (soTransacoes) => {
    setApagando(true);
    try {
      const qtd = await deleteAllTransactions();
      if (!soTransacoes) {
        await Promise.all([deleteAllCards(), deleteAllCategories(), deleteAllBudgets(), deleteAllAccounts()]);
        showToast('Todos os dados foram excluídos.', 'success');
      } else {
        showToast(`${qtd} lançamento(s) excluído(s).`, 'success');
      }
    } catch (e) {
      console.error('Erro ao excluir os dados:', e);
      showToast('Erro ao excluir. Tente novamente.', 'error');
    } finally {
      setApagando(false);
    }
  };

  return (
    <div className="space-y-6">

      {/* Importar */}
      <Cartao>
        <div className="flex items-start gap-4">
          <div className="p-2.5 bg-emerald-50 rounded-xl shrink-0">
            <Upload size={20} className="text-emerald-600" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-slate-800 mb-1">Importar lançamentos de uma planilha</h3>
            <p className="text-sm text-slate-500 mb-4">
              Tem muitos lançamentos antigos para cadastrar? Baixe a planilha modelo, preencha
              no Excel e envie de volta. Você confere tudo antes de gravar.
            </p>
            <button
              onClick={() => setMostrarImport(true)}
              className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium py-2.5 px-4 rounded-xl transition-colors shadow-sm"
            >
              <FileSpreadsheet size={16} />
              Importar planilha
            </button>
          </div>
        </div>
      </Cartao>

      {/* Exportar */}
      <Cartao>
        <div className="flex items-start gap-4">
          <div className="p-2.5 bg-sky-50 rounded-xl shrink-0">
            <Download size={20} className="text-sky-600" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-slate-800 mb-1">Exportar seus dados</h3>
            <p className="text-sm text-slate-500 mb-4">
              Baixe todos os seus lançamentos em planilha. Serve como backup e usa o mesmo
              formato da importação — dá para editar em massa no Excel e trazer de volta.
            </p>
            <button
              onClick={onExportCSV}
              className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white text-sm font-medium py-2.5 px-4 rounded-xl transition-colors shadow-sm"
            >
              <Download size={16} />
              Exportar planilha (.csv)
            </button>
          </div>
        </div>
      </Cartao>

      {/* Backup completo */}
      <Cartao>
        <div className="flex items-start gap-4">
          <div className="p-2.5 bg-indigo-50 rounded-xl shrink-0">
            <DatabaseBackup size={20} className="text-indigo-600" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-slate-800 mb-1">Backup completo</h3>
            <p className="text-sm text-slate-500 mb-4">
              Um arquivo com <strong>tudo</strong>: lançamentos com parcelas, assinaturas, estornos e
              status de pagamento, além de contas, transferências, cartões, orçamentos e categorias.
              A planilha acima leva só os lançamentos e perde essas marcações — para guardar uma
              cópia de segurança, use este.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={baixarBackup}
                className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium py-2.5 px-4 rounded-xl transition-colors shadow-sm"
              >
                <FileJson size={16} />
                Baixar backup completo
              </button>
              <button
                onClick={escolherArquivo}
                disabled={!!restaurando}
                className="inline-flex items-center gap-2 bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 disabled:opacity-60 text-sm font-medium py-2.5 px-4 rounded-xl transition-colors"
              >
                {restaurando ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                {restaurando || 'Restaurar de um arquivo'}
              </button>
              <input ref={arquivoRef} type="file" accept=".json,application/json" className="hidden" onChange={lerArquivo} />
            </div>
          </div>
        </div>
      </Cartao>

      {/* Categorias */}
      <Cartao>
        <div className="flex items-start gap-4">
          <div className="p-2.5 bg-violet-50 rounded-xl shrink-0">
            <Settings2 size={20} className="text-violet-600" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-slate-800 mb-1">Categorias personalizadas</h3>
            <p className="text-sm text-slate-500 mb-4">
              Crie categorias próprias além das que já vêm no app.
              {customCategories.length > 0 && ` Você tem ${customCategories.length} cadastrada(s).`}
            </p>
            <button
              onClick={() => setMostrarCategorias(true)}
              className="inline-flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium py-2.5 px-4 rounded-xl transition-colors"
            >
              <Settings2 size={16} />
              Gerenciar categorias
            </button>
          </div>
        </div>
      </Cartao>

      {/* Zona de perigo */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border-2 border-red-100">
        <div className="flex items-start gap-4">
          <div className="p-2.5 bg-red-50 rounded-xl shrink-0">
            <ShieldAlert size={20} className="text-red-600" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-red-800 mb-1">Zona de perigo</h3>
            <p className="text-sm text-slate-500 mb-1">
              Apagar todos os dados da sua conta de uma vez. Útil para recomeçar do zero
              depois de um período de testes.
            </p>
            <p className="text-sm text-red-700 font-medium mb-4">
              A ação é irreversível. Baixe o backup completo antes, se quiser poder voltar atrás.
            </p>
            <button
              onClick={pedirExclusao}
              disabled={apagando}
              className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white text-sm font-medium py-2.5 px-4 rounded-xl transition-colors shadow-sm"
            >
              {apagando ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
              {apagando ? 'Excluindo...' : 'Excluir todos os dados'}
            </button>
          </div>
        </div>
      </div>

      {mostrarImport && (
        <ImportModal
          onClose={() => setMostrarImport(false)}
          cards={cards}
          categoriesByType={categoriesByType}
          transactions={transactions}
          addTransactions={addTransactions}
          showToast={showToast}
        />
      )}

      {mostrarCategorias && (
        <CategoryManagerModal
          onClose={() => setMostrarCategorias(false)}
          customCategories={customCategories}
          addCategory={addCategory}
          removeCategory={removeCategory}
          showToast={showToast}
        />
      )}
    </div>
  );
}
