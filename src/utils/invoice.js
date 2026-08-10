import { todayISO } from './format';

// --- Lógica de faturas de cartão de crédito ---

// Soma n meses a um 'YYYY-MM'
export const addMonthsToYM = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
};

// Devolve 'YYYY-MM-DD' garantindo que o dia existe no mês (ex.: dia 31 em fevereiro)
export const dateInMonth = (ym, day) => {
  const [y, m] = ym.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const d = Math.min(day, daysInMonth);
  return `${ym}-${String(d).padStart(2, '0')}`;
};

// Em qual fatura ('YYYY-MM') cai uma compra feita em dateStr num cartão com este dia de fechamento?
// Compras feitas NO dia do fechamento ou depois entram na fatura do mês seguinte.
export const getInvoiceMonth = (dateStr, closingDay) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const ym = `${y}-${String(m).padStart(2, '0')}`;
  return d >= closingDay ? addMonthsToYM(ym, 1) : ym;
};

// Data de fechamento da fatura do mês ym
export const invoiceClosingDate = (ym, closingDay) => dateInMonth(ym, closingDay);

// Data de vencimento da fatura do mês ym.
// Se o dia de vencimento é depois do fechamento, vence no mesmo mês; caso contrário, no mês seguinte.
export const invoiceDueDate = (ym, closingDay, dueDay) => {
  const dueYM = dueDay > closingDay ? ym : addMonthsToYM(ym, 1);
  return dateInMonth(dueYM, dueDay);
};

// Estado da fatura: 'paga' | 'fechada' | 'aberta'
export const getInvoiceStatus = (ym, card, isPaid) => {
  if (isPaid) return 'paga';
  return todayISO() >= invoiceClosingDate(ym, card.closingDay) ? 'fechada' : 'aberta';
};
