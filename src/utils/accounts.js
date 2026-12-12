import { todayISO, currentMonthISO } from './format';
import { TYPES, PAYMENT_METHODS } from '../constants';
import { round2, dateInMonth } from './invoice';
import { forecastByDueMonth } from './forecast';

// --- Contas bancárias (Itaú, Nubank, carteira...) e o saldo de cada uma ---
//
// Conta (users/{uid}/accounts): { id, name, kind, initialBalance, balanceDate, color, isDefault }
//
// O saldo parte de um valor conhecido numa data ("saldo no fim do dia balanceDate") e soma
// só o que aconteceu DEPOIS dessa data. Assim o usuário calibra a conta com o extrato do
// banco sem precisar reclassificar o histórico antigo, e pode recalibrar quando quiser.
//
// Transferência (users/{uid}/transfers): { id, date, amount, fromAccountId, toAccountId,
// description }. Fica numa coleção própria de propósito: se fosse um lançamento, entraria
// em todas as somas de entradas/saídas do app e o mesmo dinheiro apareceria como gasto.

// Conta principal: a marcada como tal, ou a primeira em ordem alfabética
export const defaultAccount = (accounts) => {
  if (!accounts || accounts.length === 0) return null;
  return accounts.find(a => a.isDefault) || [...accounts].sort((a, b) => (a.name || '').localeCompare(b.name || ''))[0];
};

// A que conta pertence um lançamento. Lançamentos antigos (sem accountId) e os de uma conta
// que foi excluída contam na conta principal.
export const resolveAccountId = (tx, accounts) => {
  if (tx.accountId && accounts.some(a => a.id === tx.accountId)) return tx.accountId;
  return defaultAccount(accounts)?.id || null;
};

// Quando o dinheiro de fato saiu/entrou: a data do pagamento, se houver, senão a do lançamento
export const effectiveDate = (tx) => tx.paidDate || tx.date;

// Efeito de um lançamento no saldo da conta (com sinal).
// - Compra no cartão NÃO mexe na conta: quem mexe é o pagamento da fatura (que é um
//   lançamento em dinheiro com isInvoicePayment). É a mesma regra do fluxo de caixa.
// - Conta a pagar ainda pendente não mexe na conta: o dinheiro ainda não saiu.
export const accountEffect = (tx) => {
  if (tx.paymentMethod === PAYMENT_METHODS.CREDIT) return 0;
  if (tx.isPending) return 0;
  const v = tx.amount || 0;
  switch (tx.type) {
    case TYPES.ENTRADA:
    case TYPES.RESGATE:
      return v;
    case TYPES.SAIDA:
    case TYPES.INVESTIMENTO:
      return -v;
    default:
      return 0;
  }
};

/**
 * Saldo de cada conta numa data (padrão: hoje). Devolve Map id -> saldo.
 * Conta tudo o que tem data efetiva depois de balanceDate e até `ate`.
 */
export const accountBalances = (accounts, transactions, transfers = [], ate = todayISO()) => {
  const saldos = new Map();
  const corte = new Map();
  accounts.forEach(a => {
    saldos.set(a.id, a.initialBalance || 0);
    corte.set(a.id, a.balanceDate || '0000-00-00');
  });
  if (accounts.length === 0) return saldos;

  const principal = defaultAccount(accounts).id;
  const existe = (id) => saldos.has(id);
  const soma = (id, data, valor) => {
    if (!existe(id) || valor === 0) return;
    if (data > corte.get(id) && data <= ate) saldos.set(id, saldos.get(id) + valor);
  };

  transactions.forEach(tx => {
    const efeito = accountEffect(tx);
    if (efeito === 0) return;
    const id = tx.accountId && existe(tx.accountId) ? tx.accountId : principal;
    soma(id, effectiveDate(tx), efeito);
  });

  transfers.forEach(t => {
    const v = t.amount || 0;
    soma(t.fromAccountId, t.date, -v);
    soma(t.toAccountId, t.date, v);
  });

  saldos.forEach((v, id) => saldos.set(id, round2(v)));
  return saldos;
};

// Último dia do mês corrente
export const endOfCurrentMonth = () => dateInMonth(currentMonthISO(), 31);

/**
 * Previsão para o fim do mês, somando todas as contas:
 *   saldo hoje
 *   + entradas com data entre amanhã e o fim do mês
 *   − saídas e aplicações com data entre amanhã e o fim do mês (pagas ou não)
 *   − contas a pagar pendentes com data até hoje (atrasadas ou vencendo hoje)
 *   − o que falta pagar das faturas de cartão que vencem até o fim do mês (inclui atrasadas)
 *
 * Só conta o que já está lançado. Não é estimativa de consumo.
 */
export const monthEndForecast = (accounts, transactions, transfers, cards) => {
  const hoje = todayISO();
  const fim = endOfCurrentMonth();
  const saldos = accountBalances(accounts, transactions, transfers, hoje);
  let saldoHoje = 0;
  saldos.forEach(v => { saldoHoje += v; });

  let aReceber = 0;
  let aPagar = 0;
  transactions.forEach(tx => {
    if (tx.paymentMethod === PAYMENT_METHODS.CREDIT) return;
    // Pagamento de fatura com data futura (agendado) também entra aqui: a projeção das
    // faturas abaixo já o desconta do saldo da fatura, então não há dupla contagem.
    const efeito = accountEffect({ ...tx, isPending: false });
    if (efeito === 0) return;
    const data = effectiveDate(tx);
    const futuro = data > hoje && data <= fim;
    const pendenteVencido = tx.isPending && data <= hoje;
    // O que tem data efetiva até hoje e não está pendente já está no saldo de hoje
    if (!futuro && !pendenteVencido) return;
    if (efeito > 0) aReceber += efeito;
    else aPagar += -efeito;
  });

  const faturas = cards.length > 0 ? forecastByDueMonth(transactions, cards, 1)[0]?.total || 0 : 0;

  return {
    saldoHoje: round2(saldoHoje),
    aReceber: round2(aReceber),
    aPagar: round2(aPagar),
    faturas: round2(faturas),
    previsto: round2(saldoHoje + aReceber - aPagar - faturas),
    fimDoMes: fim
  };
};
