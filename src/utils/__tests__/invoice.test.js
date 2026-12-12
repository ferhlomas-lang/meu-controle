import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  addMonthsToYM, dateInMonth, getInvoiceMonth, invoiceMonthForCard,
  invoiceClosingDate, invoiceDueDate, signedAmount, summarizeInvoice,
  cardBalance, cardAvailable, getInvoiceStatus, round2
} from '../invoice';
import { TYPES, PAYMENT_METHODS } from '../../constants';

// --- Fábricas curtas para montar os cenários ---
const compra = (over = {}) => ({
  id: crypto.randomUUID(),
  type: TYPES.SAIDA,
  paymentMethod: PAYMENT_METHODS.CREDIT,
  cardId: 'c1',
  invoiceMonth: '2026-09',
  amount: 100,
  date: '2026-08-20',
  isInvoicePayment: false,
  isRefund: false,
  ...over
});

const pagamento = (over = {}) => compra({
  paymentMethod: PAYMENT_METHODS.CASH,
  isInvoicePayment: true,
  ...over
});

const cartao = (over = {}) => ({ id: 'c1', name: 'Teste', closingDay: 5, dueDay: 15, limit: 1000, ...over });

afterEach(() => vi.useRealTimers());

describe('addMonthsToYM', () => {
  it('avança e retrocede virando o ano', () => {
    expect(addMonthsToYM('2026-11', 2)).toBe('2027-01');
    expect(addMonthsToYM('2026-01', -1)).toBe('2025-12');
    expect(addMonthsToYM('2026-08', 0)).toBe('2026-08');
  });
});

describe('dateInMonth', () => {
  it('encolhe o dia para caber no mês', () => {
    expect(dateInMonth('2026-02', 31)).toBe('2026-02-28');
    expect(dateInMonth('2026-04', 31)).toBe('2026-04-30');
    expect(dateInMonth('2026-01', 31)).toBe('2026-01-31');
  });
});

describe('getInvoiceMonth', () => {
  it('compra antes do fechamento fica na fatura do mês', () => {
    expect(getInvoiceMonth('2026-08-04', 5)).toBe('2026-08');
  });

  it('compra depois do fechamento vai para a fatura seguinte', () => {
    expect(getInvoiceMonth('2026-08-06', 5)).toBe('2026-09');
  });

  it('por padrão, a compra NO dia do fechamento vai para a fatura seguinte', () => {
    expect(getInvoiceMonth('2026-08-05', 5)).toBe('2026-09');
  });

  it('com closingDayIncluded, a compra NO dia do fechamento fica nesta fatura', () => {
    expect(getInvoiceMonth('2026-08-05', 5, true)).toBe('2026-08');
    // o dia seguinte continua indo para a fatura seguinte
    expect(getInvoiceMonth('2026-08-06', 5, true)).toBe('2026-09');
  });

  it('dia de fechamento maior que o mês é limitado ao último dia', () => {
    // Cartão que fecha dia 31: em fevereiro o fechamento é dia 28
    expect(getInvoiceMonth('2026-02-27', 31)).toBe('2026-02');
    expect(getInvoiceMonth('2026-02-28', 31)).toBe('2026-03');
  });

  it('invoiceMonthForCard respeita a opção do cartão', () => {
    expect(invoiceMonthForCard('2026-08-05', cartao())).toBe('2026-09');
    expect(invoiceMonthForCard('2026-08-05', cartao({ closingDayIncluded: true }))).toBe('2026-08');
  });
});

describe('invoiceClosingDate e invoiceDueDate', () => {
  it('vence no mesmo mês quando o vencimento é depois do fechamento', () => {
    expect(invoiceClosingDate('2026-09', 5)).toBe('2026-09-05');
    expect(invoiceDueDate('2026-09', 5, 15)).toBe('2026-09-15');
  });

  it('vence no mês seguinte quando o vencimento é antes do fechamento', () => {
    expect(invoiceDueDate('2026-09', 25, 10)).toBe('2026-10-10');
  });

  it('encolhe o vencimento para caber no mês', () => {
    expect(invoiceDueDate('2026-01', 5, 31)).toBe('2026-01-31');
    expect(invoiceDueDate('2026-02', 5, 31)).toBe('2026-02-28');
  });
});

describe('signedAmount', () => {
  it('estorno entra com sinal negativo', () => {
    expect(signedAmount(compra({ amount: 80 }))).toBe(80);
    expect(signedAmount(compra({ amount: 80, isRefund: true }))).toBe(-80);
  });
});

describe('summarizeInvoice', () => {
  it('soma as compras da fatura e ignora as de outros meses e outros cartões', () => {
    const txs = [
      compra({ amount: 100 }),
      compra({ amount: 50 }),
      compra({ amount: 999, invoiceMonth: '2026-10' }),
      compra({ amount: 777, cardId: 'c2' })
    ];
    const r = summarizeInvoice(txs, 'c1', '2026-09');
    expect(r.total).toBe(150);
    expect(r.purchases).toHaveLength(2);
    expect(r.paid).toBe(0);
    expect(r.remaining).toBe(150);
  });

  it('estorno abate do total da fatura', () => {
    const txs = [compra({ amount: 200 }), compra({ amount: 50, isRefund: true })];
    expect(summarizeInvoice(txs, 'c1', '2026-09').total).toBe(150);
  });

  it('soma vários pagamentos parciais da mesma fatura', () => {
    const txs = [
      compra({ amount: 300 }),
      pagamento({ amount: 100 }),
      pagamento({ amount: 50 })
    ];
    const r = summarizeInvoice(txs, 'c1', '2026-09');
    expect(r.total).toBe(300);
    expect(r.paid).toBe(150);
    expect(r.remaining).toBe(150);
  });

  it('o pagamento da fatura não é contado como compra', () => {
    const txs = [compra({ amount: 100 }), pagamento({ amount: 100 })];
    const r = summarizeInvoice(txs, 'c1', '2026-09');
    expect(r.total).toBe(100);
    expect(r.purchases).toHaveLength(1);
  });

  // Este é o bug que a auditoria encontrou: uma compra lançada depois do pagamento
  // desaparecia da cobrança porque a fatura era marcada como paga pelo mês.
  it('compra lançada depois do pagamento reabre o saldo da fatura', () => {
    const txs = [
      compra({ amount: 300 }),
      pagamento({ amount: 300 }),
      compra({ amount: 80, date: '2026-09-03' }) // lançada com atraso
    ];
    const r = summarizeInvoice(txs, 'c1', '2026-09');
    expect(r.total).toBe(380);
    expect(r.paid).toBe(300);
    expect(r.remaining).toBe(80);
    expect(getInvoiceStatus('2026-09', cartao(), r)).toBe('parcial');
  });

  it('ordena as compras por data', () => {
    const txs = [
      compra({ amount: 10, date: '2026-08-30' }),
      compra({ amount: 20, date: '2026-08-10' })
    ];
    expect(summarizeInvoice(txs, 'c1', '2026-09').purchases.map(p => p.date))
      .toEqual(['2026-08-10', '2026-08-30']);
  });
});

describe('cardBalance e cardAvailable', () => {
  it('saldo devedor é o comprado menos o pago, somando todas as faturas', () => {
    const txs = [
      compra({ amount: 300, invoiceMonth: '2026-09' }),
      compra({ amount: 200, invoiceMonth: '2026-10' }), // parcela futura já compromete o limite
      pagamento({ amount: 300, invoiceMonth: '2026-09' })
    ];
    expect(cardBalance(txs, 'c1')).toBe(200);
    expect(cardAvailable(txs, cartao({ limit: 1000 }))).toBe(800);
  });

  it('pagamento parcial libera só a parte paga', () => {
    const txs = [compra({ amount: 500 }), pagamento({ amount: 200 })];
    expect(cardBalance(txs, 'c1')).toBe(300);
    expect(cardAvailable(txs, cartao({ limit: 1000 }))).toBe(700);
  });

  it('estorno devolve limite', () => {
    const txs = [compra({ amount: 500 }), compra({ amount: 100, isRefund: true })];
    expect(cardBalance(txs, 'c1')).toBe(400);
  });

  it('cartão sem limite cadastrado devolve null', () => {
    expect(cardAvailable([], cartao({ limit: null }))).toBeNull();
    expect(cardAvailable([], cartao({ limit: 0 }))).toBeNull();
  });
});

describe('getInvoiceStatus', () => {
  const hoje = (iso) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${iso}T12:00:00`));
  };

  it('aberta antes do fechamento', () => {
    hoje('2026-09-01');
    expect(getInvoiceStatus('2026-09', cartao(), { total: 100, paid: 0, remaining: 100 })).toBe('aberta');
  });

  it('fechada a partir do dia do fechamento', () => {
    hoje('2026-09-05');
    expect(getInvoiceStatus('2026-09', cartao(), { total: 100, paid: 0, remaining: 100 })).toBe('fechada');
  });

  it('parcial quando pagou uma parte', () => {
    hoje('2026-09-10');
    expect(getInvoiceStatus('2026-09', cartao(), { total: 100, paid: 40, remaining: 60 })).toBe('parcial');
  });

  it('paga quando não sobra nada', () => {
    hoje('2026-09-10');
    expect(getInvoiceStatus('2026-09', cartao(), { total: 100, paid: 100, remaining: 0 })).toBe('paga');
  });

  it('fatura vazia não é "paga"', () => {
    hoje('2026-09-10');
    expect(getInvoiceStatus('2026-09', cartao(), { total: 0, paid: 0, remaining: 0 })).toBe('fechada');
  });

  it('diferença de centavos não impede a fatura de contar como paga', () => {
    hoje('2026-09-10');
    expect(getInvoiceStatus('2026-09', cartao(), { total: 100, paid: 100, remaining: 0.001 })).toBe('paga');
  });
});

describe('round2', () => {
  it('corta o erro de ponto flutuante das somas', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(1.005)).toBe(1.01);
  });
});
