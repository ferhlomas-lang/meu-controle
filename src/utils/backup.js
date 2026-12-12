import { TYPES } from '../constants';

// --- Backup completo (arquivo .json) ---
//
// Diferente da planilha CSV, que só leva os lançamentos em 7 colunas, o backup leva TUDO
// com os ids originais: lançamentos com todas as marcações (parcelamento, assinatura,
// estorno, conta, status), cartões, contas, transferências, orçamentos e categorias.
//
// A restauração grava cada documento pelo próprio id. Por isso restaurar o mesmo arquivo
// duas vezes não duplica nada, e o que existe hoje e não está no arquivo continua lá.

export const BACKUP_APP = 'FinControl';
export const BACKUP_VERSION = 1;

// Coleções do usuário, na ordem em que são restauradas, com o rótulo para a tela
export const COLECOES = [
  { key: 'accounts', label: 'conta(s)' },
  { key: 'cards', label: 'cartão(ões)' },
  { key: 'categories', label: 'categoria(s) personalizada(s)' },
  { key: 'budgets', label: 'orçamento(s)' },
  { key: 'transfers', label: 'transferência(s)' },
  { key: 'transactions', label: 'lançamento(s)' }
];

export const buildBackup = (data, agora = new Date()) => ({
  app: BACKUP_APP,
  version: BACKUP_VERSION,
  exportedAt: agora.toISOString(),
  data: Object.fromEntries(COLECOES.map(({ key }) => [key, data[key] || []]))
});

// Nome sugerido do arquivo: fincontrol-backup-2026-12-12.json
export const backupFileName = (hojeISO) => `fincontrol-backup-${hojeISO}.json`;

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIPOS = Object.values(TYPES);
const idValido = (id) => typeof id === 'string' && id.length > 0 && id.length <= 200 && !id.includes('/');

// Confere um documento; devolve a mensagem do problema ou null
const problemaDoc = (key, d) => {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return 'item não é um objeto';
  const id = key === 'budgets' ? (d.id || d.category) : d.id;
  if (!idValido(id)) return 'item sem identificador válido';
  if (key === 'transactions') {
    if (!TIPOS.includes(d.type)) return `tipo desconhecido "${d.type}"`;
    if (typeof d.amount !== 'number' || !Number.isFinite(d.amount)) return 'valor inválido';
    if (typeof d.date !== 'string' || !DATA_RE.test(d.date)) return 'data inválida';
  }
  if (key === 'transfers') {
    if (typeof d.amount !== 'number' || !Number.isFinite(d.amount)) return 'valor inválido';
    if (typeof d.date !== 'string' || !DATA_RE.test(d.date)) return 'data inválida';
  }
  if (key === 'budgets' && typeof d.amount !== 'number') return 'valor inválido';
  return null;
};

/**
 * Lê e valida o texto de um arquivo de backup. Lança Error com mensagem em português se o
 * arquivo não servir. Se servir, devolve { exportedAt, data, contagem }.
 * Um único item com problema recusa o arquivo inteiro: restaurar pela metade seria pior.
 */
export const parseBackup = (texto) => {
  let obj;
  try {
    // Tira um BOM eventual (arquivo salvo de novo pelo Bloco de Notas, por exemplo)
    obj = JSON.parse(String(texto).replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('O arquivo não é um backup válido (não foi possível ler o conteúdo).');
  }
  if (!obj || obj.app !== BACKUP_APP || typeof obj.data !== 'object' || obj.data === null) {
    throw new Error('Este arquivo não é um backup do FinControl.');
  }
  if (obj.version > BACKUP_VERSION) {
    throw new Error('Este backup foi feito por uma versão mais nova do app. Atualize a página e tente de novo.');
  }

  const data = {};
  const contagem = {};
  for (const { key, label } of COLECOES) {
    const lista = obj.data[key] ?? [];
    if (!Array.isArray(lista)) throw new Error(`O backup está corrompido (${label}).`);
    for (let i = 0; i < lista.length; i++) {
      const p = problemaDoc(key, lista[i]);
      if (p) throw new Error(`O backup tem um item com problema em ${label}, posição ${i + 1}: ${p}.`);
    }
    data[key] = lista;
    contagem[key] = lista.length;
  }
  return { exportedAt: obj.exportedAt || null, data, contagem };
};

// Converte as coleções validadas em { id, data } prontos para gravar.
// Orçamentos usam a categoria como id e não guardam o campo id dentro do documento.
export const toWrites = (data) => Object.fromEntries(COLECOES.map(({ key }) => [
  key,
  (data[key] || []).map(d => {
    if (key === 'budgets') {
      const { id, ...resto } = d;
      return { id: id || d.category, data: resto };
    }
    return { id: d.id, data: d };
  })
]));
