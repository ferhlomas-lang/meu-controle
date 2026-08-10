import { describe, it, expect } from 'vitest';
import { analisarArquivo, montarTransacoes } from '../importer';
import { buildTemplateCSV, MODELO_HEADERS } from '../csv';
import { formatDate } from '../format';

const categoriesByType = {
  entrada: ['Salário', 'Extras', 'Rendimentos', 'Outros'],
  saida: ['Alimentação', 'Habitação', 'Transporte', 'Saúde', 'Lazer', 'Pets', 'Outros'],
  investimento: ['Reserva de Emergência', 'Outros'],
  resgate: ['Reserva de Emergência', 'Outros']
};

const cards = [
  { id: 'c1', name: 'Nubank', closingDay: 20, dueDay: 1 },
  { id: 'c2', name: 'Itaú Click', closingDay: 5, dueDay: 15 }
];

const CABECALHO = 'Data;Descrição;Categoria;Tipo;Pagamento;Cartão;Valor';
const ler = (linhas, transactions = []) =>
  analisarArquivo([CABECALHO, ...linhas].join('\n'), { categoriesByType, cards, transactions });

describe('importação bem-sucedida', () => {
  it('lê um arquivo correto sem erros nem avisos', () => {
    const r = ler([
      '05/08/2026;Supermercado;Alimentação;saida;Dinheiro;;350,00',
      '10/08/2026;Salário;Salário;entrada;Dinheiro;;5200,00'
    ]);
    expect(r.erroGeral).toBeNull();
    expect(r.linhas).toHaveLength(2);
    expect(r.linhas.flatMap(l => l.erros)).toEqual([]);
    expect(r.linhas.flatMap(l => l.avisos)).toEqual([]);
    expect(r.linhas.every(l => l.selecionada)).toBe(true);
  });

  it('gera lançamentos sem campos indefinidos', () => {
    const r = ler(['05/08/2026;Mercado;Alimentação;saida;Dinheiro;;350,00']);
    const tx = montarTransacoes(r.linhas)[0];
    expect(Object.values(tx).some(v => v === undefined)).toBe(false);
    expect(typeof tx.amount).toBe('number');
    expect(tx.id).toBeTruthy();
  });
});

describe('cálculo da fatura do cartão', () => {
  it('joga a compra feita a partir do fechamento para a fatura seguinte', () => {
    const r = ler([
      '25/08/2026;Depois do fechamento;Lazer;saida;Cartão;Nubank;100,00',
      '10/08/2026;Antes do fechamento;Lazer;saida;Cartão;Nubank;100,00'
    ]);
    expect(r.linhas[0].invoiceMonth).toBe('2026-09');
    expect(r.linhas[1].invoiceMonth).toBe('2026-08');
  });

  it('deduz o crédito quando só a coluna Cartão foi preenchida', () => {
    const r = ler(['05/08/2026;Compra;Lazer;saida;;Nubank;50,00']);
    expect(r.linhas[0].paymentMethod).toBe('credit');
    expect(r.linhas[0].cardId).toBe('c1');
  });

  it('reconhece o cartão mesmo com acento ou caixa diferente', () => {
    const r = ler([
      '05/08/2026;A;Lazer;saida;Cartão;nubank;50,00',
      '05/08/2026;B;Lazer;saida;Cartão;Itau Click;50,00'
    ]);
    expect(r.linhas[0].cardId).toBe('c1');
    expect(r.linhas[1].cardId).toBe('c2');
  });
});

describe('correções automáticas', () => {
  it('aceita categoria sem acento sem incomodar o usuário', () => {
    const r = ler(['05/08/2026;Mercado;Alimentacao;saida;Dinheiro;;350,00']);
    expect(r.linhas[0].category).toBe('Alimentação');
    expect(r.linhas[0].avisos).toEqual([]);
  });

  it('corrige abreviação e avisa', () => {
    const r = ler(['05/08/2026;Uber;Transp;saida;Dinheiro;;25,00']);
    expect(r.linhas[0].category).toBe('Transporte');
    expect(r.linhas[0].avisos).toHaveLength(1);
  });

  it('joga categoria inexistente em Outros, sem bloquear', () => {
    const r = ler(['05/08/2026;X;Criptomoeda;saida;Dinheiro;;50,00']);
    expect(r.linhas[0].category).toBe('Outros');
    expect(r.linhas[0].erros).toEqual([]);
    expect(r.linhas[0].avisos).toHaveLength(1);
  });

  it('corrige tipo entrada com valor negativo', () => {
    const r = ler(['05/08/2026;Estorno;Lazer;entrada;Dinheiro;;-45,00']);
    expect(r.linhas[0].type).toBe('saida');
  });

  it('assume saída quando o tipo está em branco', () => {
    const r = ler(['05/08/2026;X;Lazer;;Dinheiro;;50,00']);
    expect(r.linhas[0].type).toBe('saida');
    expect(r.linhas[0].erros).toEqual([]);
  });
});

describe('linhas com problema', () => {
  it('marca erro e desmarca a linha, sem derrubar as demais', () => {
    const r = ler([
      ';Sem data;Lazer;saida;Dinheiro;;50,00',
      '05/08/2026;Sem valor;Lazer;saida;Dinheiro;;',
      '05/08/2026;Valor zero;Lazer;saida;Dinheiro;;0,00',
      '32/13/2026;Data impossível;Lazer;saida;Dinheiro;;50,00',
      '05/08/2026;Cartão inexistente;Lazer;saida;Cartão;Banco Fake;50,00',
      '05/08/2026;Linha boa;Lazer;saida;Dinheiro;;50,00'
    ]);
    expect(r.linhas.slice(0, 5).every(l => l.erros.length > 0)).toBe(true);
    expect(r.linhas.slice(0, 5).every(l => !l.selecionada)).toBe(true);
    expect(r.linhas[5].erros).toEqual([]);
    expect(montarTransacoes(r.linhas)).toHaveLength(1);
  });
});

describe('detecção de repetidos', () => {
  it('reconhece lançamento que já existe no app', () => {
    const existentes = [{ id: 'x', date: '2026-08-01', amount: 100, description: 'Conta de luz' }];
    const r = ler(['01/08/2026;Conta de luz;Habitação;saida;Dinheiro;;100,00'], existentes);
    expect(r.linhas[0].duplicata).toBe(true);
    expect(r.linhas[0].selecionada).toBe(false);
  });

  it('reconhece repetição dentro do próprio arquivo', () => {
    const r = ler([
      '07/08/2026;Cinema;Lazer;saida;Dinheiro;;50,00',
      '07/08/2026;Cinema;Lazer;saida;Dinheiro;;50,00'
    ]);
    expect(r.linhas[0].duplicata).toBe(false);
    expect(r.linhas[1].duplicata).toBe(true);
    expect(montarTransacoes(r.linhas)).toHaveLength(1);
  });
});

describe('arquivos inválidos', () => {
  it('avisa quando faltam colunas obrigatórias', () => {
    const r = analisarArquivo('Data;Descrição\n05/08/2026;Teste', { categoriesByType, cards, transactions: [] });
    expect(r.erroGeral).toBeTruthy();
  });

  it('avisa quando o arquivo está vazio', () => {
    expect(analisarArquivo('', { categoriesByType, cards, transactions: [] }).erroGeral).toBeTruthy();
  });
});

describe('planilha modelo', () => {
  it('é lida de volta pelo próprio app sem erros', () => {
    const modelo = buildTemplateCSV(categoriesByType, cards);
    const r = analisarArquivo(modelo, { categoriesByType, cards, transactions: [] });
    expect(r.erroGeral).toBeNull();
    expect(r.linhas).toHaveLength(3);           // as linhas de instrução são ignoradas
    expect(r.linhas.flatMap(l => l.erros)).toEqual([]);
  });
});

describe('ciclo exportar e reimportar', () => {
  // Reproduz o formato gerado pelo handleExportCSV
  const exportar = (transactions) => {
    const cardById = Object.fromEntries(cards.map(c => [c.id, c]));
    const aspas = (v) => `"${(v ?? '').toString().replace(/"/g, '""')}"`;
    const rows = transactions.map(t => [
      formatDate(t.date),
      aspas(t.description),
      aspas(t.category),
      t.type,
      t.paymentMethod === 'credit' ? 'Cartão' : 'Dinheiro',
      aspas(t.cardId ? cardById[t.cardId].name : ''),
      t.amount.toFixed(2).replace('.', ',')
    ].join(';'));
    return [MODELO_HEADERS.join(';'), ...rows].join('\n');
  };

  const transactions = [
    { id: '1', date: '2026-08-05', description: 'Mercado "do seu Zé"; com ponto e vírgula', category: 'Alimentação', type: 'saida', paymentMethod: 'cash', cardId: null, amount: 350.5 },
    { id: '2', date: '2026-08-25', description: 'Cinema', category: 'Lazer', type: 'saida', paymentMethod: 'credit', cardId: 'c1', amount: 49.9 },
    { id: '3', date: '2026-08-01', description: 'Salário', category: 'Salário', type: 'entrada', paymentMethod: 'cash', cardId: null, amount: 5200 }
  ];

  it('reimporta o próprio arquivo exportado sem erros nem avisos', () => {
    const r = analisarArquivo(exportar(transactions), { categoriesByType, cards, transactions: [] });
    expect(r.erroGeral).toBeNull();
    expect(r.linhas.flatMap(l => l.erros)).toEqual([]);
    expect(r.linhas.flatMap(l => l.avisos)).toEqual([]);
    expect(r.linhas[0].description).toBe('Mercado "do seu Zé"; com ponto e vírgula');
    expect(r.linhas[0].amount).toBe(350.5);
    expect(r.linhas[1].invoiceMonth).toBe('2026-09');
  });

  it('marca tudo como repetido ao reimportar sobre os mesmos dados', () => {
    const r = analisarArquivo(exportar(transactions), { categoriesByType, cards, transactions });
    expect(r.linhas.filter(l => l.duplicata)).toHaveLength(3);
    expect(r.linhas.filter(l => l.selecionada)).toHaveLength(0);
  });
});
