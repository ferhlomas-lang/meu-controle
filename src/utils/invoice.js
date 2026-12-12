import { todayISO } from './format';
import { TYPES, PAYMENT_METHODS } from '../constants';

// --- Lógica de faturas de cartão de crédito ---

// Arredonda para centavos. Somas de float acumulam erro (0.1 + 0.2 = 0.30000000000000004),
// e aqui a diferença de um centavo decide se uma fatura conta como paga ou não.
export const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

// Tolerância para comparar valores em reais: meio centavo
const CENTAVO = 0.005;

// Soma n meses a um 'YYYY-MM'
export const addMonthsToYM = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
};

// Quantos dias tem o mês de um 'YYYY-MM'
const daysInYM = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};

// Devolve 'YYYY-MM-DD' garantindo que o dia existe no mês (ex.: dia 31 em fevereiro vira 28)
export const dateInMonth = (ym, day) => {
  const d = Math.min(day, daysInYM(ym));
  return `${ym}-${String(d).padStart(2, '0')}`;
};

// Em qual fatura ('YYYY-MM') cai uma compra feita em dateStr num cartão com este dia de fechamento?
//
// closingDayIncluded = false (padrão): a compra feita NO dia do fechamento já entra na fatura
//   seguinte — a fatura foi fechada antes da compra ser processada.
// closingDayIncluded = true: a compra feita NO dia do fechamento ainda entra na fatura que
//   fecha nesse dia. Vários emissores funcionam assim, por isso é configurável por cartão.
//
// O dia de fechamento é limitado ao tamanho do mês: um cartão que fecha dia 31 fecha dia 28
// em fevereiro, e uma compra do dia 28 de fevereiro já pertence à fatura seguinte.
export const getInvoiceMonth = (dateStr, closingDay, closingDayIncluded = false) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const ym = `${y}-${String(m).padStart(2, '0')}`;
  const fechamento = Math.min(closingDay, daysInYM(ym));
  const jaFechou = closingDayIncluded ? d > fechamento : d >= fechamento;
  return jaFechou ? addMonthsToYM(ym, 1) : ym;
};

// Mesma pergunta, recebendo o cartão inteiro. Use esta em vez de getInvoiceMonth
// nos componentes, para que a opção do cartão seja sempre respeitada.
export const invoiceMonthForCard = (dateStr, card) =>
  getInvoiceMonth(dateStr, card.closingDay, !!card.closingDayIncluded);

// Data de fechamento da fatura do mês ym
export const invoiceClosingDate = (ym, closingDay) => dateInMonth(ym, closingDay);

// Data de vencimento da fatura do mês ym.
// Se o dia de vencimento é depois do fechamento, vence no mesmo mês; caso contrário, no mês seguinte.
export const invoiceDueDate = (ym, closingDay, dueDay) => {
  const dueYM = dueDay > closingDay ? ym : addMonthsToYM(ym, 1);
  return dateInMonth(dueYM, dueDay);
};

// --- Somas ---

// Valor com sinal para somar numa fatura: estornos, reembolsos e cashback abatem em vez de somar.
export const signedAmount = (tx) => (tx.isRefund ? -(tx.amount || 0) : (tx.amount || 0));

// É uma compra (ou estorno) lançada neste cartão? O pagamento da fatura não conta como compra.
export const isCardPurchase = (tx, cardId) =>
  tx.type === TYPES.SAIDA &&
  tx.paymentMethod === PAYMENT_METHODS.CREDIT &&
  !tx.isInvoicePayment &&
  tx.cardId === cardId;

// Resumo de uma fatura: as compras, o total, quanto já foi pago e o que falta.
//
// O que define uma fatura como paga é a SOMA dos pagamentos registrados para ela, não a
// existência de um pagamento. Assim, uma compra lançada depois de a fatura ter sido paga
// reabre o saldo automaticamente, em vez de desaparecer da cobrança.
export const summarizeInvoice = (transactions, cardId, ym) => {
  const purchases = [];
  let total = 0;
  let paid = 0;

  transactions.forEach(tx => {
    if (tx.cardId !== cardId || tx.invoiceMonth !== ym) return;
    if (tx.isInvoicePayment) {
      paid += tx.amount || 0;
    } else if (isCardPurchase(tx, cardId)) {
      total += signedAmount(tx);
      purchases.push(tx);
    }
  });

  purchases.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  return {
    purchases,
    total: round2(total),
    paid: round2(paid),
    remaining: round2(total - paid)
  };
};

// Saldo devedor do cartão: tudo que foi comprado menos tudo que já foi pago, em todas as faturas.
// É este valor que consome o limite — e ele se corrige sozinho quando um pagamento é parcial
// ou quando o valor pago difere do total da fatura.
export const cardBalance = (transactions, cardId) => {
  let spent = 0;
  let paid = 0;
  transactions.forEach(tx => {
    if (tx.cardId !== cardId) return;
    if (tx.isInvoicePayment) paid += tx.amount || 0;
    else if (isCardPurchase(tx, cardId)) spent += signedAmount(tx);
  });
  return round2(spent - paid);
};

// Limite ainda disponível, ou null quando o cartão não tem limite cadastrado
export const cardAvailable = (transactions, card) => {
  const hasLimit = card.limit !== null && card.limit !== undefined && card.limit > 0;
  if (!hasLimit) return null;
  return round2(card.limit - cardBalance(transactions, card.id));
};

// Estado da fatura: 'paga' | 'parcial' | 'fechada' | 'aberta'
export const getInvoiceStatus = (ym, card, summary) => {
  const { total, paid, remaining } = summary;
  if (total > CENTAVO && remaining <= CENTAVO) return 'paga';
  if (paid > CENTAVO) return 'parcial';
  return todayISO() >= invoiceClosingDate(ym, card.closingDay) ? 'fechada' : 'aberta';
};

// --- Índices: uma passada só pelo histórico ---
//
// As telas de projeção, limite total e avisos precisam do saldo de várias faturas ao mesmo
// tempo. Chamar summarizeInvoice() para cada combinação de cartão e mês varreria a lista
// inteira dezenas de vezes; estes índices fazem tudo numa passada.

// 'cardId|YYYY-MM' -> { total, paid }
export const indexInvoices = (transactions) => {
  const map = new Map();
  transactions.forEach(tx => {
    if (!tx.cardId || !tx.invoiceMonth) return;
    const key = `${tx.cardId}|${tx.invoiceMonth}`;
    let entry = map.get(key);
    if (!entry) { entry = { total: 0, paid: 0 }; map.set(key, entry); }
    if (tx.isInvoicePayment) entry.paid += tx.amount || 0;
    else if (isCardPurchase(tx, tx.cardId)) entry.total += signedAmount(tx);
  });
  return map;
};

// Quanto falta pagar numa fatura, lendo do índice
export const remainingFromIndex = (index, cardId, ym) => {
  const entry = index.get(`${cardId}|${ym}`);
  if (!entry) return 0;
  return round2(entry.total - entry.paid);
};

// Total de uma fatura, lendo do índice
export const totalFromIndex = (index, cardId, ym) => {
  const entry = index.get(`${cardId}|${ym}`);
  return entry ? round2(entry.total) : 0;
};

// cardId -> saldo devedor (comprado menos pago), em todas as faturas
export const balancesByCard = (transactions) => {
  const map = new Map();
  transactions.forEach(tx => {
    if (!tx.cardId) return;
    let saldo = map.get(tx.cardId) || 0;
    if (tx.isInvoicePayment) saldo -= tx.amount || 0;
    else if (isCardPurchase(tx, tx.cardId)) saldo += signedAmount(tx);
    map.set(tx.cardId, saldo);
  });
  map.forEach((valor, cardId) => map.set(cardId, round2(valor)));
  return map;
};
