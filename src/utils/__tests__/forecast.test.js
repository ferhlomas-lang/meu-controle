import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { forecastByDueMonth, creditSummary, cardAlerts, invoicesDueByMonth } from '../forecast';
import { TYPES, PAYMENT_METHODS } from '../../constants';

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

// Fecha dia 5, vence dia 15 → a fatura de setembro vence em 15/09
const cartao = (over = {}) => ({ id: 'c1', name: 'Cartão A', closingDay: 5, dueDay: 15, limit: 1000, ...over });

// "Hoje" fixo em 01/09/2026 para todos os testes
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-09-01T12:00:00'));
});
afterEach(() => vi.useRealTimers());

describe('forecastByDueMonth', () => {
  it('devolve exatamente a quantidade de meses pedida, a partir do mês atual', () => {
    const meses = forecastByDueMonth([], [cartao()], 6);
    expect(meses).toHaveLength(6);
    expect(meses[0].ym).toBe('2026-09');
    expect(meses[5].ym).toBe('2027-02');
  });

  it('agrupa pelo mês de VENCIMENTO, não pelo mês da fatura', () => {
    // Cartão que fecha dia 25 e vence dia 10: a fatura de setembro vence em 10/10
    const c = cartao({ closingDay: 25, dueDay: 10 });
    const meses = forecastByDueMonth([compra({ amount: 250, invoiceMonth: '2026-09' })], [c], 6);
    expect(meses.find(m => m.ym === '2026-09').total).toBe(0);
    expect(meses.find(m => m.ym === '2026-10').total).toBe(250);
  });

  it('soma as parcelas futuras nos meses certos', () => {
    const txs = [
      compra({ amount: 100, invoiceMonth: '2026-09' }),
      compra({ amount: 100, invoiceMonth: '2026-10' }),
      compra({ amount: 100, invoiceMonth: '2026-11' })
    ];
    const meses = forecastByDueMonth(txs, [cartao()], 6);
    expect(meses.find(m => m.ym === '2026-09').total).toBe(100);
    expect(meses.find(m => m.ym === '2026-10').total).toBe(100);
    expect(meses.find(m => m.ym === '2026-11').total).toBe(100);
    expect(meses.find(m => m.ym === '2026-12').total).toBe(0);
  });

  it('projeta o que FALTA pagar, não o total da fatura', () => {
    const txs = [compra({ amount: 300 }), pagamento({ amount: 200 })];
    expect(forecastByDueMonth(txs, [cartao()], 6).find(m => m.ym === '2026-09').total).toBe(100);
  });

  it('fatura já quitada não aparece na projeção', () => {
    const txs = [compra({ amount: 300 }), pagamento({ amount: 300 })];
    const meses = forecastByDueMonth(txs, [cartao()], 6);
    expect(meses.every(m => m.total === 0)).toBe(true);
  });

  it('fatura vencida e não paga cai no mês atual, sinalizada como atrasada', () => {
    // Fatura de agosto venceu em 15/08, antes do "hoje" de 01/09
    const txs = [compra({ amount: 400, invoiceMonth: '2026-08' })];
    const setembro = forecastByDueMonth(txs, [cartao()], 6).find(m => m.ym === '2026-09');
    expect(setembro.total).toBe(400);
    expect(setembro.itens[0].atrasada).toBe(true);
  });

  it('soma cartões diferentes no mesmo mês de vencimento', () => {
    const cartoes = [cartao(), cartao({ id: 'c2', name: 'Cartão B' })];
    const txs = [
      compra({ cardId: 'c1', amount: 100 }),
      compra({ cardId: 'c2', amount: 250 })
    ];
    const setembro = forecastByDueMonth(txs, cartoes, 6).find(m => m.ym === '2026-09');
    expect(setembro.total).toBe(350);
    expect(setembro.itens).toHaveLength(2);
  });

  it('estorno reduz o valor projetado', () => {
    const txs = [compra({ amount: 300 }), compra({ amount: 50, isRefund: true })];
    expect(forecastByDueMonth(txs, [cartao()], 6).find(m => m.ym === '2026-09').total).toBe(250);
  });
});

describe('creditSummary', () => {
  it('soma limites e saldos de todos os cartões', () => {
    const cartoes = [cartao({ limit: 1000 }), cartao({ id: 'c2', limit: 3000 })];
    const txs = [compra({ cardId: 'c1', amount: 400 }), compra({ cardId: 'c2', amount: 600 })];
    const r = creditSummary(txs, cartoes);
    expect(r.limiteTotal).toBe(4000);
    expect(r.comprometido).toBe(1000);
    expect(r.disponivel).toBe(3000);
    expect(r.percentual).toBeCloseTo(25);
  });

  it('pagamento reduz o comprometido', () => {
    const txs = [compra({ amount: 500 }), pagamento({ amount: 200 })];
    expect(creditSummary(txs, [cartao({ limit: 1000 })]).comprometido).toBe(300);
  });

  it('conta cartões sem limite à parte, sem quebrar o percentual', () => {
    const cartoes = [cartao({ limit: 1000 }), cartao({ id: 'c2', limit: null })];
    const r = creditSummary([compra({ amount: 200 })], cartoes);
    expect(r.limiteTotal).toBe(1000);
    expect(r.cartoesSemLimite).toBe(1);
    expect(r.percentual).toBeCloseTo(20);
  });

  it('sinaliza cartão acima do próprio limite', () => {
    const r = creditSummary([compra({ amount: 1500 })], [cartao({ limit: 1000 })]);
    expect(r.cartoesEstourados).toBe(1);
    expect(r.disponivel).toBe(-500);
  });

  it('sem nenhum limite cadastrado, o percentual é nulo', () => {
    const r = creditSummary([compra({ amount: 200 })], [cartao({ limit: null })]);
    expect(r.temLimite).toBe(false);
    expect(r.percentual).toBeNull();
  });
});

describe('cardAlerts', () => {
  it('avisa quando o cartão está prestes a fechar', () => {
    // Fecha dia 5; hoje é 01/09 → faltam 4 dias, fora da janela padrão de 3
    expect(cardAlerts([], [cartao()]).some(a => a.tipo === 'fechamento')).toBe(false);
    // Cartão que fecha dia 3 → faltam 2 dias
    const avisos = cardAlerts([], [cartao({ closingDay: 3 })]);
    const fecha = avisos.find(a => a.tipo === 'fechamento');
    expect(fecha).toBeDefined();
    expect(fecha.dias).toBe(2);
  });

  it('avisa quando a fatura vence em poucos dias', () => {
    // Fatura de agosto do cartão que fecha dia 25 vence em 10/09 → faltam 9 dias
    const c = cartao({ closingDay: 25, dueDay: 3 });
    // fatura de agosto vence em 03/09 → faltam 2 dias
    const avisos = cardAlerts([compra({ amount: 200, invoiceMonth: '2026-08', cardId: 'c1' })], [c]);
    const vence = avisos.find(a => a.tipo === 'vencimento');
    expect(vence).toBeDefined();
    expect(vence.dias).toBe(2);
    expect(vence.valor).toBe(200);
  });

  it('avisa fatura atrasada', () => {
    // Fatura de julho venceu em 15/07 e não foi paga
    const avisos = cardAlerts([compra({ amount: 150, invoiceMonth: '2026-07' })], [cartao()]);
    const atraso = avisos.find(a => a.tipo === 'atrasada');
    expect(atraso).toBeDefined();
    expect(atraso.valor).toBe(150);
    expect(atraso.dias).toBeGreaterThan(0);
  });

  it('não avisa sobre fatura já paga', () => {
    const txs = [
      compra({ amount: 150, invoiceMonth: '2026-08' }),
      pagamento({ amount: 150, invoiceMonth: '2026-08' })
    ];
    const avisos = cardAlerts(txs, [cartao()]);
    expect(avisos.some(a => a.tipo === 'atrasada' || a.tipo === 'vencimento')).toBe(false);
  });

  it('atraso vem antes de vencimento, que vem antes de fechamento', () => {
    const c = cartao({ closingDay: 3, dueDay: 2 });
    const txs = [
      compra({ amount: 100, invoiceMonth: '2026-07' }), // atrasada
      compra({ amount: 100, invoiceMonth: '2026-08' })  // vence 02/09
    ];
    const tipos = cardAlerts(txs, [c]).map(a => a.tipo);
    expect(tipos[0]).toBe('atrasada');
    expect(tipos).toContain('fechamento');
    expect(tipos.indexOf('vencimento')).toBeLessThan(tipos.indexOf('fechamento'));
  });

  it('sem cartões, sem avisos', () => {
    expect(cardAlerts([], [])).toEqual([]);
  });
});

describe('invoicesDueByMonth (faturas previstas nas Saídas)', () => {
  it('põe o que falta de cada fatura no mês em que vence, do mês atual em diante', () => {
    const txs = [
      compra({ amount: 300, invoiceMonth: '2026-09' }),   // vence 15/09
      compra({ amount: 200, invoiceMonth: '2026-10' }),   // vence 15/10
      compra({ amount: 100, invoiceMonth: '2026-12' })    // vence 15/12
    ];
    const m = invoicesDueByMonth(txs, [cartao()], '2026-12');
    expect(m.get('2026-09')).toBe(300);
    expect(m.get('2026-10')).toBe(200);
    expect(m.has('2026-11')).toBe(false);
    expect(m.get('2026-12')).toBe(100);
  });

  it('desconta o que já foi pago, para não somar duas vezes nas Saídas', () => {
    const txs = [
      compra({ amount: 300, invoiceMonth: '2026-10' }),
      pagamento({ amount: 120, invoiceMonth: '2026-10', date: '2026-09-28' })  // adiantado
    ];
    // Os 120 já contam nas Saídas de setembro (pela data); outubro prevê só o resto
    expect(invoicesDueByMonth(txs, [cartao()], '2026-10').get('2026-10')).toBe(180);
  });

  it('fatura paga por inteiro não aparece', () => {
    const txs = [compra({ amount: 300, invoiceMonth: '2026-10' }), pagamento({ amount: 300, invoiceMonth: '2026-10' })];
    expect(invoicesDueByMonth(txs, [cartao()], '2026-10').size).toBe(0);
  });

  it('fatura vencida e não paga entra no mês atual', () => {
    const txs = [compra({ amount: 90, invoiceMonth: '2026-08' })];   // venceu 15/08
    expect(invoicesDueByMonth(txs, [cartao()], '2026-09').get('2026-09')).toBe(90);
  });

  it('mês passado ou sem cartões: nada previsto', () => {
    expect(invoicesDueByMonth([compra()], [cartao()], '2026-08').size).toBe(0);
    expect(invoicesDueByMonth([compra()], [], '2026-12').size).toBe(0);
  });

  it('alcança meses distantes (parcelas de um ano)', () => {
    const txs = [compra({ amount: 50, invoiceMonth: '2027-08' })];   // vence 15/08/2027
    expect(invoicesDueByMonth(txs, [cartao()], '2027-08').get('2027-08')).toBe(50);
  });
});
