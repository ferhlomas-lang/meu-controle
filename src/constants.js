// Tipos de transação
export const TYPES = {
  ENTRADA: 'entrada',
  SAIDA: 'saida',
  INVESTIMENTO: 'investimento',
  RESGATE: 'resgate'
};

// Formas de pagamento
export const PAYMENT_METHODS = {
  CASH: 'cash',    // Dinheiro / Débito / Pix
  CREDIT: 'credit' // Cartão de Crédito
};

// Categoria usada automaticamente ao pagar uma fatura de cartão
export const INVOICE_PAYMENT_CATEGORY = 'Cartão de Crédito - Fatura';

// Categorias padrão (objetivas). O detalhe vai na descrição do lançamento,
// e o usuário pode cadastrar categorias próprias na tela de lançamentos.
export const CATEGORIES = {
  [TYPES.ENTRADA]: [
    'Salário',
    'Extras',
    'Rendimentos',
    'Outros'
  ],
  [TYPES.SAIDA]: [
    'Alimentação',
    'Habitação',
    'Transporte',
    'Saúde',
    'Educação',
    'Filhos',
    'Lazer',
    'Pets',
    'Obrigações e Dívidas',
    INVOICE_PAYMENT_CATEGORY,
    'Doações e Presentes',
    'Outros'
  ],
  [TYPES.INVESTIMENTO]: [
    'Reserva de Emergência',
    'Investimento de Longo Prazo',
    'Outros'
  ],
  [TYPES.RESGATE]: [
    'Reserva de Emergência',
    'Investimento de Longo Prazo',
    'Outros'
  ]
};

// Cores para o Gráfico de Setores
export const PIE_COLORS = [
  '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e',
  '#10b981', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6',
  '#d946ef', '#ec4899'
];

// Cores disponíveis para os cartões de crédito
export const CARD_COLORS = [
  { id: 'slate', label: 'Grafite', from: '#334155', to: '#0f172a' },
  { id: 'violet', label: 'Violeta', from: '#7c3aed', to: '#4c1d95' },
  { id: 'blue', label: 'Azul', from: '#2563eb', to: '#1e3a8a' },
  { id: 'emerald', label: 'Verde', from: '#059669', to: '#064e3b' },
  { id: 'rose', label: 'Vermelho', from: '#e11d48', to: '#881337' },
  { id: 'amber', label: 'Dourado', from: '#d97706', to: '#78350f' }
];
