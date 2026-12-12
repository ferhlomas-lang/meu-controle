import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  defaultAccount, resolveAccountId, accountEffect, accountBalances, monthEndForecast
} from '../accounts';
import { billStatus, legacyFutureBills, initialPending, isBill } from '../bills';
import { TYPES, PAYMENT_METHODS } from '../../constants';

const conta = (over = {}) => ({ id: 'itau', name: 'Itaú', initialBalance: 1000, balanceDate: '2026-12-01', ...over });
const tx = (over = {}) => ({
  id: crypto.randomUUID(),
  type: TYPES.SAIDA,
  paymentMethod: PAYMENT_METHODS.CASH,
  cardId: null,
  amount: 100,
  date: '2026-12-05',
  isInvoicePayment: false,
  isRefund: false,
  ...over
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 12, 10, 0, 0)); // 12/12/2026
});
afterEach(() => vi.useRealTimers());

describe('conta principal', () => {
  it('usa a marcada como principal, senão a primeira em ordem alfabética', () => {
    expect(defaultAccount([])).toBeNull();
    expect(defaultAccount([conta({ id: 'z', name: 'Zeta' }), conta({ id: 'a', name: 'Alfa' })]).id).toBe('a');
    expect(defaultAccount([conta({ id: 'z', name: 'Zeta', isDefault: true }), conta({ id: 'a', name: 'Alfa' })]).id).toBe('z');
  });

  it('lançamento sem conta, ou de conta excluída, cai na principal', () => {
    const contas = [conta({ id: 'itau', isDefault: true }), conta({ id: 'nu', name: 'Nubank' })];
    expect(resolveAccountId(tx(), contas)).toBe('itau');
    expect(resolveAccountId(tx({ accountId: 'nu' }), contas)).toBe('nu');
    expect(resolveAccountId(tx({ accountId: 'apagada' }), contas)).toBe('itau');
  });
});

describe('efeito no saldo', () => {
  it('entrada e resgate somam; saída e aplicação subtraem', () => {
    expect(accountEffect(tx({ type: TYPES.ENTRADA }))).toBe(100);
    expect(accountEffect(tx({ type: TYPES.RESGATE }))).toBe(100);
    expect(accountEffect(tx({ type: TYPES.SAIDA }))).toBe(-100);
    expect(accountEffect(tx({ type: TYPES.INVESTIMENTO }))).toBe(-100);
  });

  it('compra no cartão não mexe na conta; o pagamento da fatura mexe', () => {
    expect(accountEffect(tx({ paymentMethod: PAYMENT_METHODS.CREDIT, cardId: 'c1' }))).toBe(0);
    expect(accountEffect(tx({ isInvoicePayment: true, cardId: 'c1' }))).toBe(-100);
  });

  it('conta pendente não mexe no saldo', () => {
    expect(accountEffect(tx({ isPending: true }))).toBe(0);
  });
});

describe('accountBalances', () => {
  it('parte do saldo informado e soma só o que veio depois da data do saldo', () => {
    const saldos = accountBalances([conta()], [
      tx({ date: '2026-11-30', amount: 999 }),          // antes: já estava no saldo informado
      tx({ date: '2026-12-01', amount: 999 }),          // no dia do saldo: também já estava
      tx({ date: '2026-12-02', amount: 100 }),          // depois: conta
      tx({ date: '2026-12-03', type: TYPES.ENTRADA, amount: 50 }),
      tx({ date: '2026-12-20', amount: 300 })           // futuro: ainda não aconteceu
    ]);
    expect(saldos.get('itau')).toBe(950);
  });

  it('conta paga em data diferente usa a data do pagamento', () => {
    const contas = [conta({ balanceDate: '2026-12-10' })];
    // Venceu dia 8, mas só foi paga dia 11: o dinheiro saiu depois do saldo informado
    const s = accountBalances(contas, [tx({ date: '2026-12-08', paidDate: '2026-12-11', isPending: false })]);
    expect(s.get('itau')).toBe(900);
  });

  it('transferência tira de uma conta e põe na outra, sem mudar o total', () => {
    const contas = [conta(), conta({ id: 'nu', name: 'Nubank', initialBalance: 0 })];
    const s = accountBalances(contas, [], [
      { id: 't1', date: '2026-12-05', amount: 400, fromAccountId: 'itau', toAccountId: 'nu' }
    ]);
    expect(s.get('itau')).toBe(600);
    expect(s.get('nu')).toBe(400);
  });

  it('lançamentos antigos sem conta entram na principal', () => {
    const contas = [conta({ isDefault: true }), conta({ id: 'nu', name: 'Nubank', initialBalance: 0 })];
    const s = accountBalances(contas, [tx({ amount: 10 }), tx({ amount: 20, accountId: 'nu' })]);
    expect(s.get('itau')).toBe(990);
    expect(s.get('nu')).toBe(-20);
  });

  it('não acumula erro de centavos', () => {
    const s = accountBalances([conta({ initialBalance: 0.3 })], [tx({ amount: 0.1 }), tx({ amount: 0.2 })]);
    expect(s.get('itau')).toBe(0);
  });
});

describe('monthEndForecast', () => {
  it('soma saldo, entradas e saídas até o fim do mês, pendências e faturas', () => {
    const contas = [conta({ initialBalance: 5000 })];
    const cartao = { id: 'c1', name: 'Visa', closingDay: 5, dueDay: 20, limit: 5000 };
    const transacoes = [
      tx({ date: '2026-12-02', amount: 1000 }),                                  // já no saldo
      tx({ date: '2026-12-15', amount: 200, isPending: true }),                  // a pagar este mês
      tx({ date: '2026-12-10', amount: 150, isPending: true }),                  // atrasada
      tx({ date: '2026-12-28', type: TYPES.ENTRADA, amount: 3000 }),             // a receber
      tx({ date: '2027-01-05', amount: 999, isPending: true }),                  // mês que vem: fora
      // Compra no cartão na fatura 2026-12, que vence 20/12
      tx({ paymentMethod: PAYMENT_METHODS.CREDIT, cardId: 'c1', invoiceMonth: '2026-12', date: '2026-11-20', amount: 700 })
    ];
    const f = monthEndForecast(contas, transacoes, [], [cartao]);
    expect(f.saldoHoje).toBe(4000);
    expect(f.aReceber).toBe(3000);
    expect(f.aPagar).toBe(350);
    expect(f.faturas).toBe(700);
    expect(f.previsto).toBe(4000 + 3000 - 350 - 700);
    expect(f.fimDoMes).toBe('2026-12-31');
  });

  it('pagamento de fatura agendado não é contado duas vezes', () => {
    const contas = [conta({ initialBalance: 1000 })];
    const cartao = { id: 'c1', name: 'Visa', closingDay: 5, dueDay: 20, limit: 5000 };
    const transacoes = [
      tx({ paymentMethod: PAYMENT_METHODS.CREDIT, cardId: 'c1', invoiceMonth: '2026-12', date: '2026-11-20', amount: 700 }),
      tx({ isInvoicePayment: true, cardId: 'c1', invoiceMonth: '2026-12', date: '2026-12-20', amount: 700 })
    ];
    const f = monthEndForecast(contas, transacoes, [], [cartao]);
    expect(f.faturas).toBe(0);     // a fatura já está quitada
    expect(f.aPagar).toBe(700);    // mas o dinheiro só sai dia 20
    expect(f.previsto).toBe(300);
  });
});

describe('contas a pagar', () => {
  it('só saída em dinheiro que não é pagamento de fatura é conta', () => {
    expect(isBill(tx())).toBe(true);
    expect(isBill(tx({ paymentMethod: PAYMENT_METHODS.CREDIT }))).toBe(false);
    expect(isBill(tx({ isInvoicePayment: true }))).toBe(false);
    expect(isBill(tx({ type: TYPES.ENTRADA }))).toBe(false);
  });

  it('status: paga, pendente ou atrasada', () => {
    expect(billStatus(tx())).toBe('paga');                                   // antigo, sem campo
    expect(billStatus(tx({ isPending: false }))).toBe('paga');
    expect(billStatus(tx({ isPending: true, date: '2026-12-12' }))).toBe('pendente'); // vence hoje
    expect(billStatus(tx({ isPending: true, date: '2026-12-11' }))).toBe('atrasada');
  });

  it('acha as saídas futuras antigas, sem status', () => {
    const lista = [
      tx({ date: '2026-12-20' }),                     // antiga futura: sim
      tx({ date: '2026-12-20', isPending: true }),    // já tem status
      tx({ date: '2026-12-10' }),                     // passada
      tx({ date: '2026-12-20', paymentMethod: PAYMENT_METHODS.CREDIT })
    ];
    expect(legacyFutureBills(lista)).toHaveLength(1);
  });

  it('saída nova com data futura nasce pendente, a não ser que já esteja paga', () => {
    expect(initialPending({ date: '2026-12-20', markedPaid: false })).toBe(true);
    expect(initialPending({ date: '2026-12-20', markedPaid: true })).toBe(false);
    expect(initialPending({ date: '2026-12-12', markedPaid: false })).toBe(false);
  });
});

import { normalizeTarget, accountIdFromTarget } from '../paymentTarget';

describe('alvo de pagamento dos formulários', () => {
  const contas = [conta({ id: 'itau', isDefault: true }), conta({ id: 'nu', name: 'Nubank' })];
  it('sem contas, "cash" grava sem conta', () => {
    expect(normalizeTarget('cash', [])).toBe('cash');
    expect(accountIdFromTarget('cash', [])).toBeNull();
  });
  it('com contas, "cash" vira a principal e conta excluída também', () => {
    expect(accountIdFromTarget('cash', contas)).toBe('itau');
    expect(accountIdFromTarget('acct:nu', contas)).toBe('nu');
    expect(accountIdFromTarget('acct:apagada', contas)).toBe('itau');
  });
  it('cartão não tem conta', () => {
    expect(accountIdFromTarget('card:c1', contas)).toBeNull();
  });
});
