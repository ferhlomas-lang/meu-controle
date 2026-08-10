import { useState, useMemo, useRef } from 'react';
import {
  X, Upload, Download, FileSpreadsheet, AlertTriangle, CheckCircle2,
  Copy, Loader2, ArrowLeft
} from 'lucide-react';
import { TYPES, PAYMENT_METHODS } from '../constants';
import { formatCurrency, formatDate } from '../utils/format';
import { buildTemplateCSV, downloadText } from '../utils/csv';
import { analisarArquivo, montarTransacoes } from '../utils/importer';
import { getInvoiceMonth } from '../utils/invoice';

const TIPO_LABEL = {
  [TYPES.ENTRADA]: 'Entrada',
  [TYPES.SAIDA]: 'Saída',
  [TYPES.INVESTIMENTO]: 'Investimento',
  [TYPES.RESGATE]: 'Resgate'
};

export default function ImportModal({
  onClose, cards, categoriesByType, transactions, addTransactions, showToast
}) {
  const [etapa, setEtapa] = useState('inicio');   // 'inicio' | 'revisao'
  const [linhas, setLinhas] = useState([]);
  const [erroGeral, setErroGeral] = useState(null);
  const [nomeArquivo, setNomeArquivo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const inputRef = useRef(null);

  const resumo = useMemo(() => {
    const validas = linhas.filter(l => !l.erros.length);
    return {
      total: linhas.length,
      comErro: linhas.filter(l => l.erros.length).length,
      duplicadas: linhas.filter(l => l.duplicata).length,
      comAviso: validas.filter(l => l.avisos.length).length,
      selecionadas: linhas.filter(l => l.selecionada && !l.erros.length).length
    };
  }, [linhas]);

  const baixarModelo = () => {
    downloadText('modelo-lancamentos.csv', buildTemplateCSV(categoriesByType, cards));
    showToast('Modelo baixado! Preencha no Excel e volte aqui.', 'success');
  };

  const lerArquivo = async (file) => {
    if (!file) return;
    setNomeArquivo(file.name);
    try {
      const texto = await file.text();
      const { erroGeral: erro, linhas: resultado } = analisarArquivo(texto, {
        categoriesByType, cards, transactions
      });
      setErroGeral(erro);
      setLinhas(resultado);
      setEtapa('revisao');
    } catch (e) {
      console.error('Erro ao ler o arquivo:', e);
      showToast('Não consegui ler esse arquivo. Ele é mesmo um CSV?', 'error');
    }
  };

  const alternarLinha = (idx) => {
    setLinhas(prev => prev.map((l, i) =>
      i === idx && !l.erros.length ? { ...l, selecionada: !l.selecionada } : l
    ));
  };

  const marcarTodas = (valor) => {
    setLinhas(prev => prev.map(l => (l.erros.length ? l : { ...l, selecionada: valor })));
  };

  // Permite corrigir a categoria direto na revisão
  const mudarCategoria = (idx, novaCategoria) => {
    setLinhas(prev => prev.map((l, i) => (i === idx ? { ...l, category: novaCategoria } : l)));
  };

  // Trocar o cartão recalcula em qual fatura a compra cai
  const mudarCartao = (idx, novoCardId) => {
    setLinhas(prev => prev.map((l, i) => {
      if (i !== idx) return l;
      const cartao = cards.find(c => c.id === novoCardId);
      return {
        ...l,
        cardId: novoCardId || null,
        paymentMethod: novoCardId ? PAYMENT_METHODS.CREDIT : PAYMENT_METHODS.CASH,
        invoiceMonth: cartao?.closingDay && l.date ? getInvoiceMonth(l.date, cartao.closingDay) : null
      };
    }));
  };

  const importar = async () => {
    const txs = montarTransacoes(linhas);
    if (!txs.length) {
      showToast('Nenhuma linha selecionada para importar.', 'error');
      return;
    }
    setSalvando(true);
    try {
      // O Firestore aceita no máximo 500 operações por lote
      for (let i = 0; i < txs.length; i += 400) {
        await addTransactions(txs.slice(i, i + 400));
      }
      showToast(`${txs.length} lançamento(s) importado(s) com sucesso!`, 'success');
      onClose();
    } catch (e) {
      console.error('Erro ao importar:', e);
      showToast('Erro ao salvar os lançamentos. Tente novamente.', 'error');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 print:hidden">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col">

        {/* Cabeçalho */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            {etapa === 'revisao' && (
              <button
                onClick={() => { setEtapa('inicio'); setLinhas([]); setErroGeral(null); }}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                title="Voltar"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div>
              <h3 className="text-lg font-bold text-slate-800">Importar lançamentos</h3>
              {nomeArquivo && etapa === 'revisao' && (
                <p className="text-xs text-slate-400">{nomeArquivo}</p>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* ---------- ETAPA 1: instruções e upload ---------- */}
        {etapa === 'inicio' && (
          <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
            <p className="text-sm text-slate-600">
              Se você tem muitos lançamentos antigos para cadastrar, preencher uma planilha
              costuma ser mais rápido do que lançar um a um. São dois passos:
            </p>

            {/* Passo 1 */}
            <div className="border border-slate-200 rounded-2xl p-5">
              <div className="flex items-start gap-4">
                <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0">1</div>
                <div className="flex-1">
                  <h4 className="font-semibold text-slate-800 mb-1">Baixe a planilha modelo</h4>
                  <p className="text-sm text-slate-500 mb-3">
                    Ela já vem com exemplos preenchidos e a lista das suas categorias e cartões.
                    Abra no Excel ou no Google Planilhas, apague os exemplos e coloque os seus dados.
                  </p>
                  <button
                    onClick={baixarModelo}
                    className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium py-2.5 px-4 rounded-xl transition-colors shadow-sm"
                  >
                    <Download size={16} />
                    Baixar modelo (.csv)
                  </button>
                </div>
              </div>
            </div>

            {/* Passo 2 */}
            <div className="border border-slate-200 rounded-2xl p-5">
              <div className="flex items-start gap-4">
                <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0">2</div>
                <div className="flex-1">
                  <h4 className="font-semibold text-slate-800 mb-1">Envie a planilha preenchida</h4>
                  <p className="text-sm text-slate-500 mb-3">
                    No Excel, salve com <strong>Arquivo → Salvar como → CSV</strong>.
                    Nada é gravado antes de você conferir na tela seguinte.
                  </p>
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".csv,.txt,text/csv"
                    className="hidden"
                    onChange={(e) => lerArquivo(e.target.files?.[0])}
                  />
                  <button
                    onClick={() => inputRef.current?.click()}
                    className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white text-sm font-medium py-2.5 px-4 rounded-xl transition-colors shadow-sm"
                  >
                    <Upload size={16} />
                    Escolher arquivo
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-xs text-slate-500 space-y-1.5">
              <p className="font-semibold text-slate-600 flex items-center gap-2">
                <FileSpreadsheet size={14} /> Detalhes que ajudam
              </p>
              <p>• Datas no formato <strong>dia/mês/ano</strong> (25/12/2026). Também aceitamos 2026-12-25.</p>
              <p>• Valores sempre positivos, com vírgula nos centavos: <strong>1.234,56</strong>.</p>
              <p>• Não precisa informar o mês da fatura: o app calcula pelo fechamento do cartão.</p>
              <p>• Categoria escrita com erro de acento é corrigida automaticamente.</p>
              <p>• Lançamentos repetidos são detectados e já vêm desmarcados.</p>
            </div>
          </div>
        )}

        {/* ---------- ETAPA 2: revisão ---------- */}
        {etapa === 'revisao' && (
          <>
            {erroGeral ? (
              <div className="p-6 overflow-y-auto">
                <div className="bg-red-50 border border-red-200 rounded-2xl p-5 flex items-start gap-3">
                  <AlertTriangle size={20} className="text-red-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-red-800 mb-1">Não consegui ler a planilha</p>
                    <p className="text-sm text-red-700">{erroGeral}</p>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Resumo */}
                <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 shrink-0">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                    <span className="flex items-center gap-1.5 text-emerald-700 font-medium">
                      <CheckCircle2 size={14} /> {resumo.selecionadas} para importar
                    </span>
                    {resumo.duplicadas > 0 && (
                      <span className="flex items-center gap-1.5 text-amber-700">
                        <Copy size={14} /> {resumo.duplicadas} repetido(s)
                      </span>
                    )}
                    {resumo.comAviso > 0 && (
                      <span className="flex items-center gap-1.5 text-sky-700">
                        <AlertTriangle size={14} /> {resumo.comAviso} ajustado(s)
                      </span>
                    )}
                    {resumo.comErro > 0 && (
                      <span className="flex items-center gap-1.5 text-red-700">
                        <AlertTriangle size={14} /> {resumo.comErro} com problema
                      </span>
                    )}
                    <span className="text-slate-400">de {resumo.total} linha(s)</span>
                    <div className="ml-auto flex gap-2">
                      <button onClick={() => marcarTodas(true)} className="text-emerald-700 hover:underline font-medium">Marcar todas</button>
                      <span className="text-slate-300">|</span>
                      <button onClick={() => marcarTodas(false)} className="text-slate-500 hover:underline">Desmarcar todas</button>
                    </div>
                  </div>
                </div>

                {/* Lista */}
                <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-3 space-y-2">
                  {linhas.map((l, idx) => {
                    const temErro = l.erros.length > 0;
                    return (
                      <div
                        key={idx}
                        className={`rounded-xl border p-3 transition-colors ${
                          temErro
                            ? 'bg-red-50 border-red-200'
                            : l.selecionada
                              ? 'bg-white border-emerald-200'
                              : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={l.selecionada}
                            disabled={temErro}
                            onChange={() => alternarLinha(idx)}
                            className="mt-1 w-4 h-4 accent-emerald-600 shrink-0 disabled:opacity-30"
                          />

                          <div className="flex-1 min-w-0">
                            {/* Linha principal */}
                            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                              <span className="text-xs text-slate-400 font-mono">#{l.linhaArquivo}</span>
                              <span className="font-medium text-slate-800 truncate">{l.description}</span>
                              <span className={`font-semibold ml-auto ${
                                l.type === TYPES.ENTRADA || l.type === TYPES.RESGATE ? 'text-emerald-600' : 'text-slate-700'
                              }`}>
                                {l.amount !== null ? formatCurrency(l.amount) : '—'}
                              </span>
                            </div>

                            {/* Detalhes editáveis */}
                            {!temErro && (
                              <div className="flex flex-wrap items-center gap-2 mt-2">
                                <span className="text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded-lg">
                                  {formatDate(l.date)}
                                </span>
                                <span className="text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded-lg">
                                  {TIPO_LABEL[l.type]}
                                </span>
                                <select
                                  value={l.category}
                                  onChange={(e) => mudarCategoria(idx, e.target.value)}
                                  className="text-xs bg-white border border-slate-200 rounded-lg px-2 py-1 outline-none focus:border-emerald-500"
                                >
                                  {(categoriesByType[l.type] || []).map(c => (
                                    <option key={c} value={c}>{c}</option>
                                  ))}
                                </select>
                                {cards.length > 0 && l.type === TYPES.SAIDA && (
                                  <select
                                    value={l.cardId || ''}
                                    onChange={(e) => mudarCartao(idx, e.target.value)}
                                    className="text-xs bg-white border border-slate-200 rounded-lg px-2 py-1 outline-none focus:border-emerald-500"
                                  >
                                    <option value="">Dinheiro/Débito</option>
                                    {cards.map(c => (
                                      <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            )}

                            {/* Erros */}
                            {l.erros.map((e, i) => (
                              <p key={i} className="text-xs text-red-700 mt-1.5 flex items-start gap-1.5">
                                <AlertTriangle size={12} className="shrink-0 mt-0.5" /> {e}
                              </p>
                            ))}

                            {/* Duplicata */}
                            {l.duplicata && (
                              <p className="text-xs text-amber-700 mt-1.5 flex items-start gap-1.5">
                                <Copy size={12} className="shrink-0 mt-0.5" /> {l.motivoDuplicata}
                              </p>
                            )}

                            {/* Avisos */}
                            {l.avisos.map((a, i) => (
                              <p key={i} className="text-xs text-sky-700 mt-1 flex items-start gap-1.5">
                                <AlertTriangle size={12} className="shrink-0 mt-0.5" /> {a}
                              </p>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Rodapé */}
            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-3 shrink-0">
              <button
                onClick={onClose}
                className="py-2.5 px-4 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={importar}
                disabled={salvando || resumo.selecionadas === 0}
                className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-sm font-medium py-2.5 px-5 rounded-xl transition-colors shadow-sm"
              >
                {salvando ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                {salvando ? 'Importando...' : `Importar ${resumo.selecionadas} lançamento(s)`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
