import { describe, it, expect } from 'vitest';
import { buildBackup, parseBackup, toWrites, backupFileName } from '../backup';

const amostra = {
  transactions: [{ id: 't1', type: 'saida', amount: 10.5, date: '2026-12-01', recurrenceType: 'fixed', groupId: 'g1', isPending: true }],
  cards: [{ id: 'c1', name: 'Visa', closingDay: 5, dueDay: 15 }],
  accounts: [{ id: 'a1', name: 'Itaú', initialBalance: 100, balanceDate: '2026-12-01' }],
  transfers: [{ id: 'x1', amount: 50, date: '2026-12-02', fromAccountId: 'a1', toAccountId: 'a2' }],
  budgets: [{ id: 'Alimentação', category: 'Alimentação', amount: 800 }],
  categories: [{ id: 'k1', type: 'saida', name: 'Academia' }]
};

describe('backup', () => {
  it('ida e volta preserva tudo, inclusive as marcações dos lançamentos', () => {
    const texto = JSON.stringify(buildBackup(amostra, new Date('2026-12-12T12:00:00Z')));
    const lido = parseBackup(texto);
    expect(lido.data).toEqual(amostra);
    expect(lido.contagem.transactions).toBe(1);
    expect(lido.exportedAt).toBe('2026-12-12T12:00:00.000Z');
  });

  it('aceita arquivo com BOM no início', () => {
    const texto = '\uFEFF' + JSON.stringify(buildBackup(amostra));
    expect(parseBackup(texto).contagem.cards).toBe(1);
  });

  it('coleção ausente vira lista vazia (backup antigo sem contas)', () => {
    const b = buildBackup(amostra);
    delete b.data.accounts;
    delete b.data.transfers;
    const lido = parseBackup(JSON.stringify(b));
    expect(lido.data.accounts).toEqual([]);
    expect(lido.contagem.transfers).toBe(0);
  });

  it('recusa arquivo que não é backup', () => {
    expect(() => parseBackup('isto não é json')).toThrow(/não é um backup válido/);
    expect(() => parseBackup('{"a":1}')).toThrow(/não é um backup do FinControl/);
    expect(() => parseBackup(JSON.stringify({ ...buildBackup(amostra), version: 99 }))).toThrow(/versão mais nova/);
  });

  it('recusa o arquivo inteiro se um lançamento estiver com problema', () => {
    const b = buildBackup(amostra);
    b.data.transactions.push({ id: 't2', type: 'saida', amount: '10', date: '2026-12-01' });
    expect(() => parseBackup(JSON.stringify(b))).toThrow(/lançamento\(s\), posição 2: valor inválido/);
  });

  it('recusa id com barra, que escaparia da coleção', () => {
    const b = buildBackup(amostra);
    b.data.cards[0].id = '../outro';
    expect(() => parseBackup(JSON.stringify(b))).toThrow(/identificador/);
  });

  it('orçamento grava pela categoria e sem o campo id dentro', () => {
    const w = toWrites(amostra);
    expect(w.budgets[0]).toEqual({ id: 'Alimentação', data: { category: 'Alimentação', amount: 800 } });
    expect(w.transactions[0].id).toBe('t1');
    expect(w.transactions[0].data.isPending).toBe(true);
  });

  it('nome do arquivo leva a data', () => {
    expect(backupFileName('2026-12-12')).toBe('fincontrol-backup-2026-12-12.json');
  });
});
