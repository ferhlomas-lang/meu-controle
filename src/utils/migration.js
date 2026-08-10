import { TYPES, INVOICE_PAYMENT_CATEGORY } from '../constants';

// Conversão das categorias antigas (detalhadas) para as novas (objetivas)
const EXPLICIT = {
  'Obrigações - Dívidas (Empréstimos)': 'Obrigações e Dívidas',
  'Extras - Doações e Presentes': 'Doações e Presentes'
};

const PREFIXES = ['Alimentação', 'Educação', 'Filhos', 'Habitação', 'Lazer', 'Pets', 'Transporte', 'Saúde'];

// Devolve a nova categoria, ou null se o lançamento não precisa de migração
export const migrateCategory = (tx) => {
  if (tx.type !== TYPES.SAIDA || !tx.category) return null;
  if (tx.category === INVOICE_PAYMENT_CATEGORY) return null;
  if (EXPLICIT[tx.category]) return EXPLICIT[tx.category];
  const match = tx.category.match(/^(.+?) - .+$/);
  if (match && PREFIXES.includes(match[1])) return match[1];
  return null;
};

export const findMigratable = (transactions) =>
  transactions.filter(tx => migrateCategory(tx) !== null);
