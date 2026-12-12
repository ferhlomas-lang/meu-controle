import { todayISO } from './format';
import { TYPES, PAYMENT_METHODS } from '../constants';

// --- Contas a pagar (luz, aluguel, escola...) ---
//
// Uma "conta" é uma saída em dinheiro/débito/Pix que não é pagamento de fatura.
// O status vem do campo isPending:
//   isPending === true  → ainda não foi paga ('pendente', ou 'atrasada' se a data passou)
//   qualquer outro valor → paga (inclui todos os lançamentos antigos, de antes do campo existir)
//
// Compras no cartão não têm status próprio: quem é paga é a fatura (ver invoice.js).

export const isBill = (tx) =>
  tx.type === TYPES.SAIDA &&
  tx.paymentMethod !== PAYMENT_METHODS.CREDIT &&
  !tx.isInvoicePayment;

export const billStatus = (tx, hoje = todayISO()) => {
  if (!isBill(tx) || tx.isPending !== true) return 'paga';
  return tx.date < hoje ? 'atrasada' : 'pendente';
};

// Saídas futuras lançadas antes de existir o status: hoje elas contam como pagas e
// mexeriam no saldo sozinhas quando a data chegasse. Servem para o aviso de conversão.
export const legacyFutureBills = (transactions, hoje = todayISO()) =>
  transactions.filter(tx => isBill(tx) && tx.date > hoje && tx.isPending === undefined);

// Status inicial de uma saída nova: com data futura nasce pendente, a não ser que o
// usuário tenha marcado que já pagou.
export const initialPending = ({ date, markedPaid }, hoje = todayISO()) =>
  markedPaid ? false : date > hoje;
