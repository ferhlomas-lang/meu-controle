import { TYPES, PAYMENT_METHODS } from '../constants';
import { currentMonthISO } from './format';
import { addMonthsToYM, round2 } from './invoice';

// Sufixo "(3/12)" que o app coloca em lançamentos parcelados e recorrentes
const SUFIXO_PARCELA = /\s*\(\s*\d+\s*\/\s*\d+\s*\)\s*$/;

// Nome limpo, para exibir
export const nomeLimpo = (descricao) => (descricao || '').replace(SUFIXO_PARCELA, '').trim();

// Chave de agrupamento: minúsculas, sem acento, sem pontuação, sem o sufixo de parcela
export const chaveDescricao = (descricao) =>
  nomeLimpo(descricao)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const ehCompraNoCredito = (tx) =>
  tx.type === TYPES.SAIDA &&
  tx.paymentMethod === PAYMENT_METHODS.CREDIT &&
  !tx.isInvoicePayment &&
  !tx.isRefund &&
  !!tx.invoiceMonth;

// Monta o resumo de um grupo de cobranças que se repetem
const montarItem = (lancamentos, origem) => {
  const ordenados = [...lancamentos].sort((a, b) => (a.invoiceMonth || '').localeCompare(b.invoiceMonth || ''));
  const meses = [...new Set(ordenados.map(t => t.invoiceMonth))];
  const ultimo = ordenados[ordenados.length - 1];
  const valores = ordenados.map(t => t.amount || 0);
  const valorAtual = round2(ultimo.amount || 0);

  return {
    id: origem === 'cadastrada' ? `g-${ultimo.groupId}` : `d-${chaveDescricao(ultimo.description)}`,
    nome: nomeLimpo(ultimo.description),
    origem,                                   // 'cadastrada' | 'detectada'
    cardId: ultimo.cardId,
    valorAtual,
    valorMinimo: round2(Math.min(...valores)),
    valorMaximo: round2(Math.max(...valores)),
    meses: meses.length,
    primeiroMes: meses[0],
    ultimoMes: meses[meses.length - 1],
    cobrancas: ordenados.length
  };
};

/**
 * Encontra cobranças recorrentes no cartão — assinaturas, mensalidades, serviços.
 *
 * Duas origens, tratadas de formas diferentes de propósito:
 *
 *  'cadastrada' — você lançou como "Fixo Mensal" no formulário. Tem certeza absoluta,
 *                 porque o lançamento guarda recurrenceType: 'fixed'.
 *
 *  'detectada'  — a mesma descrição, com valor parecido, aparece em vários meses de fatura.
 *                 É o caso que interessa: a assinatura que você esqueceu que assinou.
 *
 * Parcelamento NÃO entra. Um notebook em 12x tem descrição e valor iguais em doze faturas
 * seguidas, ou seja, é indistinguível de uma assinatura olhando só para os números — por
 * isso qualquer lançamento com groupId ou com sufixo "(3/12)" fica de fora da detecção.
 * Lançamentos antigos, feitos antes de o app gravar recurrenceType, caem nessa exclusão:
 * eles não aparecem aqui, o que é preferível a listar uma parcela como assinatura.
 */
export const detectSubscriptions = (
  transactions,
  { minMeses = 3, mesesInativa = 2, variacaoMaxima = 1.2 } = {}
) => {
  const compras = transactions.filter(ehCompraNoCredito);

  // --- Cadastradas explicitamente como fixo mensal ---
  const porGrupo = new Map();
  compras.forEach(tx => {
    if (tx.recurrenceType !== 'fixed' || !tx.groupId) return;
    if (!porGrupo.has(tx.groupId)) porGrupo.set(tx.groupId, []);
    porGrupo.get(tx.groupId).push(tx);
  });

  // --- Detectadas por repetição ---
  const porDescricao = new Map();
  compras.forEach(tx => {
    // Fora: qualquer coisa que faça parte de um grupo, ou que carregue o sufixo de parcela
    if (tx.groupId) return;
    if (SUFIXO_PARCELA.test(tx.description || '')) return;
    const chave = chaveDescricao(tx.description);
    if (!chave) return;
    if (!porDescricao.has(chave)) porDescricao.set(chave, []);
    porDescricao.get(chave).push(tx);
  });

  const itens = [];

  porGrupo.forEach(lancamentos => itens.push(montarItem(lancamentos, 'cadastrada')));

  porDescricao.forEach(lancamentos => {
    const meses = new Set(lancamentos.map(t => t.invoiceMonth));
    if (meses.size < minMeses) return;

    // O valor precisa ser estável. Sem isso, "Supermercado" todo mês viraria assinatura.
    const valores = lancamentos.map(t => t.amount || 0).filter(v => v > 0);
    if (!valores.length) return;
    const menor = Math.min(...valores);
    const maior = Math.max(...valores);
    if (menor <= 0 || maior / menor > variacaoMaxima) return;

    itens.push(montarItem(lancamentos, 'detectada'));
  });

  // Ativa = ainda foi cobrada recentemente
  const corte = addMonthsToYM(currentMonthISO(), -mesesInativa);
  itens.forEach(item => { item.ativa = item.ultimoMes >= corte; });

  itens.sort((a, b) => {
    if (a.ativa !== b.ativa) return a.ativa ? -1 : 1;
    return b.valorAtual - a.valorAtual;
  });

  const ativas = itens.filter(i => i.ativa);
  const totalMensal = round2(ativas.reduce((acc, i) => acc + i.valorAtual, 0));

  return {
    itens,
    ativas: ativas.length,
    inativas: itens.length - ativas.length,
    totalMensal,
    totalAnual: round2(totalMensal * 12)
  };
};
