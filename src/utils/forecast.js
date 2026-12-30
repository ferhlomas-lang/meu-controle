import { todayISO, currentMonthISO, daysBetween } from './format';
import {
  addMonthsToYM, invoiceMonthForCard, invoiceClosingDate, invoiceDueDate,
  indexInvoices, remainingFromIndex, totalFromIndex, balancesByCard, round2
} from './invoice';

// Meio centavo: tolerância para tratar um saldo como zerado
const CENTAVO = 0.005;

// Quantas faturas de cada cartão vale a pena olhar para montar a projeção.
// -2 pega faturas fechadas e ainda não pagas; o limite de cima cobre as parcelas futuras.
const JANELA_ANTES = 2;

/**
 * Projeção de quanto você vai desembolsar em cartão nos próximos meses.
 *
 * Só conta o que JÁ está lançado — parcelas e assinaturas registradas. Não é previsão de
 * consumo futuro: é o compromisso que você já assumiu e ainda não pagou.
 *
 * O agrupamento é pelo MÊS DE VENCIMENTO, não pelo mês da fatura. É a pergunta que
 * importa na hora de planejar: "quanto sai do meu bolso em outubro?" — e dois cartões
 * com fechamentos diferentes podem ter faturas de setembro que vencem em meses distintos.
 */
export const forecastByDueMonth = (transactions, cards, meses = 6) => {
  const hoje = todayISO();
  const primeiroMes = currentMonthISO();
  const index = indexInvoices(transactions);

  const buckets = new Map();
  for (let i = 0; i < meses; i++) {
    const ym = addMonthsToYM(primeiroMes, i);
    buckets.set(ym, { ym, total: 0, itens: [] });
  }

  cards.forEach(card => {
    const faturaAtual = invoiceMonthForCard(hoje, card);
    for (let k = -JANELA_ANTES; k <= meses + 1; k++) {
      const ym = addMonthsToYM(faturaAtual, k);
      const falta = remainingFromIndex(index, card.id, ym);
      if (falta <= CENTAVO) continue;

      const vencimento = invoiceDueDate(ym, card.closingDay, card.dueDay);
      const atrasada = vencimento < hoje;
      // Uma fatura vencida e não paga entra no mês corrente, sinalizada como atrasada
      const chave = atrasada ? primeiroMes : vencimento.slice(0, 7);
      const bucket = buckets.get(chave);
      if (!bucket) continue;

      bucket.itens.push({ card, invoiceYM: ym, dueDate: vencimento, valor: falta, atrasada });
      bucket.total = round2(bucket.total + falta);
    }
  });

  return [...buckets.values()].map(b => ({
    ...b,
    itens: b.itens.sort((a, z) => a.dueDate.localeCompare(z.dueDate))
  }));
};

/**
 * Quanto do limite conjunto de todos os cartões está comprometido.
 * É o número que mostra risco de verdade — um cartão folgado pode esconder outro estourado.
 */
export const creditSummary = (transactions, cards) => {
  const saldos = balancesByCard(transactions);

  let limiteTotal = 0;
  let comprometido = 0;
  let cartoesSemLimite = 0;
  let cartoesEstourados = 0;

  cards.forEach(card => {
    const saldo = saldos.get(card.id) || 0;
    comprometido += saldo;
    if (card.limit > 0) {
      limiteTotal += card.limit;
      if (saldo > card.limit) cartoesEstourados++;
    } else {
      cartoesSemLimite++;
    }
  });

  limiteTotal = round2(limiteTotal);
  comprometido = round2(comprometido);

  return {
    limiteTotal,
    comprometido,
    disponivel: round2(limiteTotal - comprometido),
    // Só faz sentido mostrar percentual se todos os cartões têm limite cadastrado
    percentual: limiteTotal > 0 ? Math.min(100, Math.max(0, (comprometido / limiteTotal) * 100)) : null,
    cartoesSemLimite,
    cartoesEstourados,
    temLimite: limiteTotal > 0
  };
};

/**
 * Avisos acionáveis sobre os cartões, para hoje.
 *
 * Três situações, em ordem de urgência:
 *  - 'atrasada'   fatura venceu e ainda tem saldo
 *  - 'vencimento' fatura vence em poucos dias e ainda tem saldo
 *  - 'fechamento' o cartão fecha em poucos dias (compre no outro para ganhar prazo)
 */
export const cardAlerts = (
  transactions,
  cards,
  { diasParaFechamento = 3, diasParaVencimento = 5 } = {}
) => {
  const hoje = todayISO();
  const index = indexInvoices(transactions);
  const avisos = [];

  cards.forEach(card => {
    const faturaAtual = invoiceMonthForCard(hoje, card);

    // Fechamento próximo
    const fechamento = invoiceClosingDate(faturaAtual, card.closingDay);
    const diasAteFechar = daysBetween(hoje, fechamento);
    if (diasAteFechar >= 0 && diasAteFechar <= diasParaFechamento) {
      avisos.push({
        id: `fecha-${card.id}-${faturaAtual}`,
        tipo: 'fechamento',
        card,
        dias: diasAteFechar,
        data: fechamento,
        valor: totalFromIndex(index, card.id, faturaAtual)
      });
    }

    // Faturas em aberto que vencem em breve ou já venceram
    for (let k = -JANELA_ANTES; k <= 1; k++) {
      const ym = addMonthsToYM(faturaAtual, k);
      const falta = remainingFromIndex(index, card.id, ym);
      if (falta <= CENTAVO) continue;

      const vencimento = invoiceDueDate(ym, card.closingDay, card.dueDay);
      const dias = daysBetween(hoje, vencimento);
      if (dias < 0) {
        avisos.push({ id: `atraso-${card.id}-${ym}`, tipo: 'atrasada', card, invoiceYM: ym, dias: -dias, data: vencimento, valor: falta });
      } else if (dias <= diasParaVencimento) {
        avisos.push({ id: `vence-${card.id}-${ym}`, tipo: 'vencimento', card, invoiceYM: ym, dias, data: vencimento, valor: falta });
      }
    }
  });

  const ordem = { atrasada: 0, vencimento: 1, fechamento: 2 };
  return avisos.sort((a, b) => (ordem[a.tipo] - ordem[b.tipo]) || (a.dias - b.dias));
};

// Quantos meses vão de 'YYYY-MM' a 'YYYY-MM' (pode ser negativo)
const mesesEntre = (de, ate) => {
  const [y1, m1] = de.split('-').map(Number);
  const [y2, m2] = ate.split('-').map(Number);
  return (y2 * 12 + m2) - (y1 * 12 + m1);
};

/**
 * O que falta pagar das faturas de cartão em cada mês de vencimento, do mês atual até
 * `ateYM`. Devolve Map 'YYYY-MM' -> valor. Usado para as Saídas do Painel nos meses
 * atual e futuros, onde o pagamento da fatura ainda não foi lançado.
 *
 * - Meses passados ficam de fora: neles vale o que foi pago de fato (o lançamento de
 *   pagamento já está nas Saídas, pela data).
 * - Não conta nada duas vezes: o valor é o que FALTA (total − pagamentos). Um pagamento já
 *   lançado conta nas Saídas pela data dele e sai deste valor.
 * - Fatura vencida e não paga entra no mês atual, igual à projeção de faturas.
 */
export const invoicesDueByMonth = (transactions, cards, ateYM) => {
  const mapa = new Map();
  const atual = currentMonthISO();
  const n = mesesEntre(atual, ateYM) + 1;
  if (cards.length === 0 || n < 1) return mapa;
  forecastByDueMonth(transactions, cards, n).forEach(b => {
    if (b.total > CENTAVO) mapa.set(b.ym, b.total);
  });
  return mapa;
};
