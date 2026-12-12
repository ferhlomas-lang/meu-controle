import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { detectSubscriptions, nomeLimpo, chaveDescricao } from '../subscriptions';
import { TYPES, PAYMENT_METHODS } from '../../constants';

const compra = (over = {}) => ({
  id: crypto.randomUUID(),
  type: TYPES.SAIDA,
  paymentMethod: PAYMENT_METHODS.CREDIT,
  cardId: 'c1',
  description: 'Netflix',
  amount: 39.9,
  date: '2026-06-10',
  invoiceMonth: '2026-06',
  groupId: null,
  recurrenceType: null,
  isInvoicePayment: false,
  isRefund: false,
  ...over
});

// Mesma cobrança repetida em vários meses de fatura
const repetir = (meses, over = {}) =>
  meses.map(ym => compra({ invoiceMonth: ym, ...over }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-09-01T12:00:00'));
});
afterEach(() => vi.useRealTimers());

describe('nomeLimpo e chaveDescricao', () => {
  it('tira o sufixo de parcela do nome', () => {
    expect(nomeLimpo('Notebook (3/12)')).toBe('Notebook');
    expect(nomeLimpo('Netflix')).toBe('Netflix');
  });

  it('agrupa variações de escrita da mesma cobrança', () => {
    expect(chaveDescricao('Academia Smart')).toBe(chaveDescricao('ACADEMIA  SMART'));
    expect(chaveDescricao('Anuidade Cartão')).toBe(chaveDescricao('anuidade cartao'));
    expect(chaveDescricao('Netflix')).not.toBe(chaveDescricao('Spotify'));
  });
});

describe('detectSubscriptions — detecção por repetição', () => {
  it('encontra a mesma cobrança repetida em três meses', () => {
    const r = detectSubscriptions(repetir(['2026-06', '2026-07', '2026-08']));
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0].nome).toBe('Netflix');
    expect(r.itens[0].origem).toBe('detectada');
    expect(r.itens[0].meses).toBe(3);
    expect(r.totalMensal).toBe(39.9);
    expect(r.totalAnual).toBe(478.8);
  });

  it('dois meses ainda não bastam', () => {
    expect(detectSubscriptions(repetir(['2026-07', '2026-08'])).itens).toHaveLength(0);
  });

  it('ignora valores instáveis — supermercado não é assinatura', () => {
    const txs = [
      compra({ description: 'Supermercado', amount: 320, invoiceMonth: '2026-06' }),
      compra({ description: 'Supermercado', amount: 780, invoiceMonth: '2026-07' }),
      compra({ description: 'Supermercado', amount: 455, invoiceMonth: '2026-08' })
    ];
    expect(detectSubscriptions(txs).itens).toHaveLength(0);
  });

  it('aceita um reajuste pequeno de preço', () => {
    const txs = [
      compra({ amount: 39.9, invoiceMonth: '2026-06' }),
      compra({ amount: 39.9, invoiceMonth: '2026-07' }),
      compra({ amount: 44.9, invoiceMonth: '2026-08' })
    ];
    const r = detectSubscriptions(txs);
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0].valorAtual).toBe(44.9);   // usa o valor mais recente
    expect(r.itens[0].valorMinimo).toBe(39.9);
    expect(r.itens[0].valorMaximo).toBe(44.9);
  });

  // O ponto crítico: um parcelamento tem descrição e valor iguais em vários meses,
  // exatamente como uma assinatura. Ele NÃO pode ser listado aqui.
  it('não confunde parcelamento com assinatura', () => {
    const grupo = crypto.randomUUID();
    const txs = ['2026-06', '2026-07', '2026-08', '2026-09'].map((ym, i) =>
      compra({
        description: `Notebook (${i + 1}/4)`,
        amount: 500,
        invoiceMonth: ym,
        groupId: grupo,
        recurrenceType: 'installment'
      })
    );
    expect(detectSubscriptions(txs).itens).toHaveLength(0);
  });

  it('ignora estorno, pagamento de fatura e compra fora do cartão', () => {
    const txs = [
      ...repetir(['2026-06', '2026-07', '2026-08'], { isRefund: true }),
      ...repetir(['2026-06', '2026-07', '2026-08'], { description: 'Fatura', isInvoicePayment: true }),
      ...repetir(['2026-06', '2026-07', '2026-08'], { description: 'Padaria', paymentMethod: PAYMENT_METHODS.CASH })
    ];
    expect(detectSubscriptions(txs).itens).toHaveLength(0);
  });
});

describe('detectSubscriptions — cadastradas como fixo mensal', () => {
  it('reconhece um grupo com recurrenceType fixed, mesmo com o sufixo de parcela', () => {
    const grupo = crypto.randomUUID();
    const txs = ['2026-07', '2026-08', '2026-09'].map((ym, i) =>
      compra({
        description: `Spotify (${i + 1}/3)`,
        amount: 21.9,
        invoiceMonth: ym,
        groupId: grupo,
        recurrenceType: 'fixed'
      })
    );
    const r = detectSubscriptions(txs);
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0].nome).toBe('Spotify');
    expect(r.itens[0].origem).toBe('cadastrada');
    expect(r.totalMensal).toBe(21.9);
  });

  it('um grupo fixo com poucos meses ainda conta, porque foi declarado', () => {
    const grupo = crypto.randomUUID();
    const txs = [compra({ groupId: grupo, recurrenceType: 'fixed', invoiceMonth: '2026-09' })];
    expect(detectSubscriptions(txs).itens).toHaveLength(1);
  });
});

describe('detectSubscriptions — ativas e inativas', () => {
  it('marca como parada a cobrança que sumiu há meses', () => {
    // Hoje é setembro/2026; a última cobrança foi em março
    const r = detectSubscriptions(repetir(['2026-01', '2026-02', '2026-03']));
    expect(r.itens[0].ativa).toBe(false);
    expect(r.inativas).toBe(1);
    expect(r.totalMensal).toBe(0); // inativa não entra no custo mensal
  });

  it('ativas vêm primeiro e ordenadas do mais caro para o mais barato', () => {
    const txs = [
      ...repetir(['2026-01', '2026-02', '2026-03'], { description: 'Antiga', amount: 999 }),
      ...repetir(['2026-07', '2026-08', '2026-09'], { description: 'Barata', amount: 10 }),
      ...repetir(['2026-07', '2026-08', '2026-09'], { description: 'Cara', amount: 100 })
    ];
    const r = detectSubscriptions(txs);
    expect(r.itens.map(i => i.nome)).toEqual(['Cara', 'Barata', 'Antiga']);
    expect(r.ativas).toBe(2);
    expect(r.totalMensal).toBe(110);
  });
});
