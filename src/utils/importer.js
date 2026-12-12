// --- Transformação das linhas do CSV em lançamentos do app ---
//
// A ideia é nunca rejeitar o arquivo inteiro por causa de uma linha ruim.
// Cada linha é avaliada isoladamente e recebe:
//   - erros:  impedem a importação daquela linha
//   - avisos: o app corrigiu algo sozinho e o usuário deve conferir
//   - duplicata: já existe algo igual, então vem desmarcada por padrão

import { TYPES, PAYMENT_METHODS } from '../constants';
import { invoiceMonthForCard } from './invoice';
import {
  parseCSV, mapHeaders, parseDate, parseAmount, parseType,
  parsePaymentMethod, bestMatch, normalize
} from './csv';

// Chave usada para detectar lançamentos repetidos
const dupKey = (date, amount, description) =>
  `${date}|${Number(amount).toFixed(2)}|${normalize(description)}`;

export const analisarArquivo = (texto, { categoriesByType, cards, transactions }) => {
  const linhas = parseCSV(texto);

  if (linhas.length < 2) {
    return { erroGeral: 'O arquivo está vazio ou tem apenas o cabeçalho.', linhas: [] };
  }

  const mapa = mapHeaders(linhas[0]);

  if (mapa.date === -1 || mapa.amount === -1) {
    return {
      erroGeral:
        'Não encontrei as colunas obrigatórias "Data" e "Valor" no cabeçalho. ' +
        'Baixe o modelo de planilha e use os mesmos nomes de coluna.',
      linhas: []
    };
  }

  // Índice das transações que já existem, para detectar repetição
  const existentes = new Set(
    transactions.map(t => dupKey(t.date, t.amount, t.description))
  );
  const vistasNoArquivo = new Set();

  const nomesCartoes = cards.map(c => c.name);
  const campo = (linha, idx) => (idx >= 0 && idx < linha.length ? linha[idx].trim() : '');

  const resultado = [];

  for (let i = 1; i < linhas.length; i++) {
    const linha = linhas[i];

    // Linhas de comentário do modelo (começam com #) são ignoradas silenciosamente
    if (campo(linha, 0).startsWith('#')) continue;

    const erros = [];
    const avisos = [];

    // --- Data ---
    const dataBruta = campo(linha, mapa.date);
    const date = parseDate(dataBruta);
    if (!date) {
      erros.push(dataBruta ? `Data "${dataBruta}" não reconhecida` : 'Data em branco');
    }

    // --- Valor ---
    const valorBruto = campo(linha, mapa.amount);
    const { value: amount, negative } = parseAmount(valorBruto);
    if (amount === null) {
      erros.push(valorBruto ? `Valor "${valorBruto}" não reconhecido` : 'Valor em branco');
    } else if (amount === 0) {
      erros.push('O valor não pode ser zero');
    }

    // --- Descrição ---
    let description = campo(linha, mapa.description);
    if (!description) {
      description = 'Lançamento importado';
      avisos.push('Sem descrição no arquivo');
    }

    // --- Tipo ---
    const tipoBruto = campo(linha, mapa.type);
    let type = parseType(tipoBruto);
    if (!type) {
      // Sem tipo utilizável: saída é o caso mais comum num controle de gastos
      type = TYPES.SAIDA;
      if (tipoBruto) avisos.push(`Tipo "${tipoBruto}" não reconhecido, assumido como saída`);
      else avisos.push('Tipo em branco, assumido como saída');
    } else if (negative && type === TYPES.ENTRADA) {
      // Extratos marcam saídas com sinal negativo: o sinal contradiz o texto
      type = TYPES.SAIDA;
      avisos.push('Valor negativo com tipo "entrada", corrigido para saída');
    }

    // --- Categoria ---
    const catBruta = campo(linha, mapa.category);
    const catsDoTipo = categoriesByType[type] || [];
    let category;
    if (!catBruta) {
      category = 'Outros';
      avisos.push('Categoria em branco, usando "Outros"');
    } else {
      const achou = bestMatch(catBruta, catsDoTipo);
      if (achou) {
        category = achou;
        if (normalize(achou) !== normalize(catBruta)) {
          avisos.push(`Categoria "${catBruta}" corrigida para "${achou}"`);
        }
      } else {
        category = 'Outros';
        avisos.push(`Categoria "${catBruta}" não existe, usando "Outros"`);
      }
    }

    // --- Forma de pagamento e cartão ---
    const pagBruto = campo(linha, mapa.payment);
    const cartaoBruto = campo(linha, mapa.card);
    let paymentMethod = parsePaymentMethod(pagBruto);
    let cardId = null;

    // Crédito só faz sentido em saídas
    if (paymentMethod === PAYMENT_METHODS.CREDIT && type !== TYPES.SAIDA) {
      paymentMethod = PAYMENT_METHODS.CASH;
      avisos.push('Cartão de crédito só vale para saídas, alterado para dinheiro/débito');
    }

    // Se preencheu o cartão mas esqueceu o pagamento, entende a intenção
    if (paymentMethod === PAYMENT_METHODS.CASH && cartaoBruto && type === TYPES.SAIDA) {
      paymentMethod = PAYMENT_METHODS.CREDIT;
      avisos.push('Cartão informado, então o pagamento foi marcado como crédito');
    }

    if (paymentMethod === PAYMENT_METHODS.CREDIT) {
      if (!cards.length) {
        erros.push('Pagamento no cartão, mas nenhum cartão está cadastrado no app');
      } else if (!cartaoBruto) {
        if (cards.length === 1) {
          cardId = cards[0].id;
          avisos.push(`Cartão em branco, usando "${cards[0].name}"`);
        } else {
          erros.push('Pagamento no cartão, mas a coluna "Cartão" está em branco');
        }
      } else {
        const nome = bestMatch(cartaoBruto, nomesCartoes);
        const cartao = nome ? cards.find(c => c.name === nome) : null;
        if (cartao) {
          cardId = cartao.id;
          if (normalize(nome) !== normalize(cartaoBruto)) {
            avisos.push(`Cartão "${cartaoBruto}" entendido como "${nome}"`);
          }
        } else {
          erros.push(`Cartão "${cartaoBruto}" não está cadastrado no app`);
        }
      }
    }

    // --- Mês da fatura (calculado, nunca vem do arquivo) ---
    let invoiceMonth = null;
    if (cardId && date) {
      const cartao = cards.find(c => c.id === cardId);
      if (cartao?.closingDay) invoiceMonth = invoiceMonthForCard(date, cartao);
    }

    // --- Duplicatas ---
    let duplicata = false;
    let motivoDuplicata = '';
    if (!erros.length) {
      const chave = dupKey(date, amount, description);
      if (existentes.has(chave)) {
        duplicata = true;
        motivoDuplicata = 'Já existe um lançamento igual no app';
      } else if (vistasNoArquivo.has(chave)) {
        duplicata = true;
        motivoDuplicata = 'Esta linha se repete dentro do próprio arquivo';
      }
      vistasNoArquivo.add(chave);
    }

    resultado.push({
      linhaArquivo: i + 1,
      date,
      description,
      category,
      type,
      amount,
      paymentMethod,
      cardId,
      invoiceMonth,
      erros,
      avisos,
      duplicata,
      motivoDuplicata,
      // Vem desmarcada se tiver erro ou for duplicata
      selecionada: erros.length === 0 && !duplicata
    });
  }

  if (!resultado.length) {
    return { erroGeral: 'Não encontrei nenhuma linha de dados no arquivo.', linhas: [] };
  }

  return { erroGeral: null, linhas: resultado };
};

// Converte as linhas aprovadas no formato que o Firestore espera
export const montarTransacoes = (linhas) =>
  linhas
    .filter(l => l.selecionada && !l.erros.length)
    .map(l => ({
      id: crypto.randomUUID(),
      type: l.type,
      description: l.description,
      amount: l.amount,
      category: l.category,
      date: l.date,
      paymentMethod: l.paymentMethod,
      cardId: l.cardId,
      invoiceMonth: l.invoiceMonth,
      groupId: null,
      isInvoicePayment: false,
      isRefund: false,
      importedAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    }));
