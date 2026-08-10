import { describe, it, expect } from 'vitest';
import {
  parseCSV, mapHeaders, parseDate, parseAmount,
  parseType, parsePaymentMethod, bestMatch
} from '../csv';

describe('parseDate', () => {
  it('entende o formato brasileiro', () => {
    expect(parseDate('05/08/2026')).toBe('2026-08-05');
    expect(parseDate('5/8/2026')).toBe('2026-08-05');
    expect(parseDate('05-08-2026')).toBe('2026-08-05');
    expect(parseDate('05.08.2026')).toBe('2026-08-05');
  });

  it('entende o formato ISO', () => {
    expect(parseDate('2026-08-05')).toBe('2026-08-05');
  });

  it('completa o ano abreviado', () => {
    expect(parseDate('05/08/26')).toBe('2026-08-05');
  });

  it('recusa datas que não existem', () => {
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('29/02/2025')).toBeNull();   // 2025 não é bissexto
    expect(parseDate('ontem')).toBeNull();
    expect(parseDate('')).toBeNull();
  });

  it('aceita 29 de fevereiro em ano bissexto', () => {
    expect(parseDate('29/02/2024')).toBe('2024-02-29');
  });
});

describe('parseAmount', () => {
  it('entende o formato brasileiro', () => {
    expect(parseAmount('1.234,56').value).toBe(1234.56);
    expect(parseAmount('1234,56').value).toBe(1234.56);
    expect(parseAmount('1.234.567,89').value).toBe(1234567.89);
  });

  it('entende o formato americano', () => {
    expect(parseAmount('1,234.56').value).toBe(1234.56);
    expect(parseAmount('1234.56').value).toBe(1234.56);
  });

  it('distingue separador de milhar de decimal', () => {
    expect(parseAmount('1.234').value).toBe(1234);   // milhar
    expect(parseAmount('12.34').value).toBe(12.34);  // decimal
  });

  it('remove o símbolo de moeda', () => {
    expect(parseAmount('R$ 1.234,56').value).toBe(1234.56);
  });

  it('reconhece negativos por sinal e por parênteses', () => {
    expect(parseAmount('-50,00')).toEqual({ value: 50, negative: true });
    expect(parseAmount('(100,00)')).toEqual({ value: 100, negative: true });
  });

  it('devolve nulo para entrada inválida', () => {
    expect(parseAmount('abc').value).toBeNull();
    expect(parseAmount('').value).toBeNull();
  });
});

describe('parseType', () => {
  it('aceita sinônimos comuns', () => {
    expect(parseType('Despesa')).toBe('saida');
    expect(parseType('gasto')).toBe('saida');
    expect(parseType('receita')).toBe('entrada');
    expect(parseType('aporte')).toBe('investimento');
    expect(parseType('saque')).toBe('resgate');
  });

  it('ignora acento e maiúscula', () => {
    expect(parseType('Saída')).toBe('saida');
    expect(parseType('ENTRADA')).toBe('entrada');
  });

  it('tolera erro de digitação', () => {
    expect(parseType('saidaa')).toBe('saida');
  });
});

describe('parsePaymentMethod', () => {
  it('reconhece cartão de crédito', () => {
    expect(parsePaymentMethod('Cartão')).toBe('credit');
    expect(parsePaymentMethod('Cartão de Crédito')).toBe('credit');
  });

  it('trata o resto como dinheiro/débito', () => {
    expect(parsePaymentMethod('PIX')).toBe('cash');
    expect(parsePaymentMethod('Dinheiro')).toBe('cash');
    expect(parsePaymentMethod('')).toBe('cash');
  });
});

describe('bestMatch', () => {
  const cats = ['Alimentação', 'Habitação', 'Transporte', 'Saúde', 'Lazer', 'Pets', 'Outros'];

  it('encontra ignorando acento e maiúscula', () => {
    expect(bestMatch('Alimentacao', cats)).toBe('Alimentação');
    expect(bestMatch('alimentacao', cats)).toBe('Alimentação');
    expect(bestMatch('saude', cats)).toBe('Saúde');
  });

  it('completa abreviações', () => {
    expect(bestMatch('Transp', cats)).toBe('Transporte');
  });

  it('não força correspondência quando nada é parecido', () => {
    expect(bestMatch('Criptomoedas', cats)).toBeNull();
  });

  it('não confunde palavras curtas diferentes', () => {
    expect(bestMatch('Pets', cats)).toBe('Pets');
  });
});

describe('parseCSV', () => {
  it('detecta ponto e vírgula como separador', () => {
    const r = parseCSV('Data;Valor\n05/08/2026;350,00');
    expect(r).toHaveLength(2);
    expect(r[1]).toEqual(['05/08/2026', '350,00']);
  });

  it('detecta vírgula como separador', () => {
    const r = parseCSV('Data,Valor\n05/08/2026,350.00');
    expect(r[1]).toEqual(['05/08/2026', '350.00']);
  });

  it('preserva vírgula dentro de aspas', () => {
    const r = parseCSV('Data,Descrição,Valor\n05/08/2026,"Mercado, do bairro",350.00');
    expect(r[1][1]).toBe('Mercado, do bairro');
    expect(r[1]).toHaveLength(3);
  });

  it('entende aspas escapadas', () => {
    const r = parseCSV('Data;Desc\n05/08/2026;"Ele disse ""oi"""');
    expect(r[1][1]).toBe('Ele disse "oi"');
  });

  it('ignora BOM do Excel e linhas em branco', () => {
    expect(parseCSV('﻿Data;Valor\n05/08/2026;10,00\n\n\n')).toHaveLength(2);
  });
});

describe('mapHeaders', () => {
  it('mapeia o cabeçalho do modelo', () => {
    expect(mapHeaders(['Data', 'Descrição', 'Categoria', 'Tipo', 'Pagamento', 'Cartão', 'Valor']))
      .toEqual({ date: 0, description: 1, category: 2, type: 3, payment: 4, card: 5, amount: 6 });
  });

  it('aceita nomes alternativos de coluna', () => {
    const m = mapHeaders(['DATA', 'HISTORICO', 'VALOR (R$)']);
    expect([m.date, m.description, m.amount]).toEqual([0, 1, 2]);
  });

  it('marca coluna ausente com -1', () => {
    expect(mapHeaders(['Data', 'Descrição', 'Valor']).category).toBe(-1);
  });
});
