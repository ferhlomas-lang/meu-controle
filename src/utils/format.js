// Utilitários de formatação e datas (sempre em fuso horário local)

export const formatCurrency = (value) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);
};

export const formatDate = (dateString) => {
  if (!dateString || typeof dateString !== 'string') return '-';
  const [year, month, day] = dateString.split('-');
  return `${day}/${month}/${year}`;
};

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export const MONTH_NAMES_SHORT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
];

// 'YYYY-MM' -> 'Julho/2026'
export const formatMonthYear = (ym) => {
  if (!ym) return '-';
  const [year, month] = ym.split('-').map(Number);
  return `${MONTH_NAMES[month - 1]}/${year}`;
};

// Data de hoje em fuso local ('YYYY-MM-DD') — evita o problema do UTC perto da meia-noite
export const todayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Mês atual em fuso local ('YYYY-MM')
export const currentMonthISO = () => todayISO().slice(0, 7);

// Quantos dias separam duas datas 'YYYY-MM-DD'. Negativo quando 'to' já passou.
export const daysBetween = (fromStr, toStr) => {
  const [fy, fm, fd] = fromStr.split('-').map(Number);
  const [ty, tm, td] = toStr.split('-').map(Number);
  return Math.round((new Date(ty, tm - 1, td) - new Date(fy, fm - 1, fd)) / 86400000);
};
