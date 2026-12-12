// --- Leitura e escrita de planilhas CSV ---
//
// O objetivo aqui é ser tolerante: o usuário vai preencher a planilha no Excel,
// no Google Sheets ou no LibreOffice, e cada um salva de um jeito. Aceitamos
// variações de separador, de formato de data e de formato de valor.

import { TYPES, PAYMENT_METHODS } from '../constants';

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------

// Remove acentos, espaços extras e maiúsculas — usado para comparar textos
export const normalize = (str) =>
  (str ?? '')
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')   // tira os acentos separados pelo NFD
    .replace(/\s+/g, ' ');

// Distância de Levenshtein: quantas edições separam duas palavras.
// Usada para sugerir a categoria mais parecida quando o usuário digita errado.
const levenshtein = (a, b) => {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const curr = [i + 1];
    for (let j = 0; j < b.length; j++) {
      const cost = a[i] === b[j] ? 0 : 1;
      curr[j + 1] = Math.min(curr[j] + 1, prev[j + 1] + 1, prev[j] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
};

// Encontra o item mais parecido de uma lista. Devolve null se nada for próximo o bastante.
export const bestMatch = (value, options) => {
  const alvo = normalize(value);
  if (!alvo) return null;

  let melhor = null;
  let melhorDistancia = Infinity;

  for (const opt of options) {
    const cand = normalize(opt);
    if (cand === alvo) return opt;               // acerto exato (ignorando acento/caixa)
    if (cand.startsWith(alvo) || alvo.startsWith(cand)) {
      if (melhorDistancia > 0.5) { melhor = opt; melhorDistancia = 0.5; }
      continue;
    }
    const dist = levenshtein(alvo, cand);
    if (dist < melhorDistancia) { melhorDistancia = dist; melhor = opt; }
  }

  // Aceita no máximo ~35% de diferença: evita casar "Pets" com "Lazer"
  const limite = Math.max(2, Math.floor(alvo.length * 0.35));
  return melhorDistancia <= limite ? melhor : null;
};

// ---------------------------------------------------------------------------
// Parsing do arquivo
// ---------------------------------------------------------------------------

// Descobre o separador olhando a primeira linha (Excel BR usa ';', outros usam ',')
const detectDelimiter = (line) => {
  const candidatos = [';', ',', '\t', '|'];
  let melhor = ';';
  let maior = 0;
  for (const d of candidatos) {
    // conta ocorrências fora de aspas
    let count = 0;
    let dentroAspas = false;
    for (const ch of line) {
      if (ch === '"') dentroAspas = !dentroAspas;
      else if (ch === d && !dentroAspas) count++;
    }
    if (count > maior) { maior = count; melhor = d; }
  }
  return melhor;
};

// Divide o texto em linhas e colunas respeitando aspas e quebras de linha internas
export const parseCSV = (text) => {
  // Remove o BOM que o Excel costuma colocar no início
  const limpo = text.replace(/^\uFEFF/, '');
  const primeiraLinha = limpo.split(/\r?\n/).find(l => l.trim()) || '';
  const delim = detectDelimiter(primeiraLinha);

  const linhas = [];
  let campo = '';
  let linha = [];
  let dentroAspas = false;

  for (let i = 0; i < limpo.length; i++) {
    const ch = limpo[i];

    if (dentroAspas) {
      if (ch === '"') {
        if (limpo[i + 1] === '"') { campo += '"'; i++; }  // aspas escapadas ("")
        else dentroAspas = false;
      } else {
        campo += ch;
      }
      continue;
    }

    if (ch === '"') { dentroAspas = true; continue; }
    if (ch === delim) { linha.push(campo); campo = ''; continue; }
    if (ch === '\r') continue;
    if (ch === '\n') { linha.push(campo); linhas.push(linha); linha = []; campo = ''; continue; }
    campo += ch;
  }
  linha.push(campo);
  linhas.push(linha);

  // Descarta linhas totalmente vazias
  return linhas.filter(l => l.some(c => c.trim() !== ''));
};

// ---------------------------------------------------------------------------
// Conversão de valores
// ---------------------------------------------------------------------------

// Aceita: 05/08/2026, 5-8-2026, 2026-08-05, 05.08.2026
// Devolve sempre 'YYYY-MM-DD', ou null se não reconhecer.
export const parseDate = (raw) => {
  const s = (raw ?? '').toString().trim();
  if (!s) return null;

  // Já no formato ISO
  const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (iso) {
    const [, y, m, d] = iso;
    return montarData(+y, +m, +d);
  }

  // Formato brasileiro: dia primeiro
  const br = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (br) {
    const [, d, m, yRaw] = br;
    let y = +yRaw;
    if (y < 100) y += y < 70 ? 2000 : 1900;   // "26" -> 2026
    return montarData(y, +m, +d);
  }

  return null;
};

const montarData = (y, m, d) => {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const diasNoMes = new Date(y, m, 0).getDate();
  if (d > diasNoMes) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

// Aceita: 1.234,56 | 1234,56 | 1,234.56 | 1234.56 | R$ 1.234,56 | (100,00) | -50
// Devolve número positivo + indicação se estava negativo.
export const parseAmount = (raw) => {
  let s = (raw ?? '').toString().trim();
  if (!s) return { value: null, negative: false };

  // Parênteses indicam negativo na contabilidade: (100,00)
  const parenteses = /^\(.*\)$/.test(s);
  if (parenteses) s = s.slice(1, -1);

  // Remove símbolo de moeda, espaços e espaço fino
  s = s.replace(/R\$/gi, '').replace(/[\s\u00a0\u202f]/g, '');

  const negativo = parenteses || s.startsWith('-');
  s = s.replace(/^[+-]/, '');

  const temVirgula = s.includes(',');
  const temPonto = s.includes('.');

  if (temVirgula && temPonto) {
    // O separador decimal é o que aparece por último
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (temVirgula) {
    s = s.replace(',', '.');
  } else if (temPonto) {
    // "1.234" é milhar; "1.23" é decimal. Decide pela quantidade de casas.
    const partes = s.split('.');
    const ultima = partes[partes.length - 1];
    if (partes.length > 2 || ultima.length === 3) s = s.replace(/\./g, '');
  }

  const n = parseFloat(s);
  if (!isFinite(n)) return { value: null, negative: false };
  return { value: Math.abs(n), negative: negativo };
};

// Reconhece o tipo do lançamento a partir do que o usuário escreveu
const TIPOS_ACEITOS = {
  [TYPES.ENTRADA]: ['entrada', 'entradas', 'receita', 'receitas', 'credito', 'ganho', 'renda', 'recebimento'],
  [TYPES.SAIDA]: ['saida', 'saidas', 'despesa', 'despesas', 'debito', 'gasto', 'gastos', 'pagamento'],
  [TYPES.INVESTIMENTO]: ['investimento', 'investimentos', 'aplicacao', 'aporte'],
  [TYPES.RESGATE]: ['resgate', 'resgates', 'retirada', 'saque']
};

export const parseType = (raw) => {
  const s = normalize(raw);
  if (!s) return null;
  for (const [tipo, sinonimos] of Object.entries(TIPOS_ACEITOS)) {
    if (sinonimos.includes(s)) return tipo;
  }
  const chute = bestMatch(s, Object.values(TIPOS_ACEITOS).flat());
  if (!chute) return null;
  for (const [tipo, sinonimos] of Object.entries(TIPOS_ACEITOS)) {
    if (sinonimos.includes(chute)) return tipo;
  }
  return null;
};

// Reconhece a forma de pagamento
const CREDITO = ['cartao', 'cartao de credito', 'credito', 'card', 'fatura'];
const DINHEIRO = ['dinheiro', 'debito', 'pix', 'a vista', 'avista', 'especie', 'transferencia', 'ted', 'doc', 'boleto', 'conta'];

export const parsePaymentMethod = (raw) => {
  const s = normalize(raw);
  if (!s) return PAYMENT_METHODS.CASH;
  if (CREDITO.some(c => s.includes(c))) return PAYMENT_METHODS.CREDIT;
  if (DINHEIRO.some(c => s.includes(c))) return PAYMENT_METHODS.CASH;
  return PAYMENT_METHODS.CASH;
};

// ---------------------------------------------------------------------------
// Cabeçalhos
// ---------------------------------------------------------------------------

// Nomes aceitos para cada coluna, na ordem de preferência
const COLUNAS = {
  date: ['data', 'data do lancamento', 'dia', 'date', 'data compra', 'data da compra'],
  description: ['descricao', 'descricao do lancamento', 'historico', 'lancamento', 'detalhe', 'description', 'estabelecimento'],
  category: ['categoria', 'category', 'classificacao'],
  type: ['tipo', 'type', 'natureza'],
  payment: ['pagamento', 'forma de pagamento', 'forma pagamento', 'meio de pagamento', 'metodo'],
  card: ['cartao', 'cartao de credito', 'nome do cartao', 'card'],
  amount: ['valor', 'valor (r$)', 'montante', 'quantia', 'amount', 'total', 'preco']
};

// Descobre qual índice de coluna corresponde a cada campo
export const mapHeaders = (headerRow) => {
  const norm = headerRow.map(h => normalize(h));
  const mapa = {};

  for (const [campo, nomes] of Object.entries(COLUNAS)) {
    let idx = -1;
    // 1ª tentativa: correspondência exata
    for (const nome of nomes) {
      idx = norm.findIndex(h => h === nome);
      if (idx !== -1) break;
    }
    // 2ª tentativa: o cabeçalho contém o nome esperado
    if (idx === -1) {
      for (const nome of nomes) {
        idx = norm.findIndex(h => h.includes(nome));
        if (idx !== -1) break;
      }
    }
    mapa[campo] = idx;
  }
  return mapa;
};

// ---------------------------------------------------------------------------
// Download do modelo
// ---------------------------------------------------------------------------

export const MODELO_HEADERS = ['Data', 'Descrição', 'Categoria', 'Tipo', 'Pagamento', 'Cartão', 'Valor'];

// Gera o conteúdo do arquivo modelo, com exemplos e a lista de categorias válidas
export const buildTemplateCSV = (categoriesByType, cards = []) => {
  const nomeCartao = cards[0]?.name || 'Nome do seu cartão';
  const catSaida = categoriesByType?.[TYPES.SAIDA] || [];
  const catEntrada = categoriesByType?.[TYPES.ENTRADA] || [];

  const linhas = [
    MODELO_HEADERS.join(';'),
    `01/01/2026;Supermercado do mês;${catSaida[0] || 'Alimentação'};saida;Dinheiro;;350,00`,
    `05/01/2026;Salário;${catEntrada[0] || 'Salário'};entrada;Dinheiro;;5200,00`,
    `10/01/2026;Compra parcelada na loja;${catSaida[2] || 'Transporte'};saida;Cartão;${nomeCartao};189,90`,
    '',
    '# ---------------------------------------------------------------',
    '# COMO PREENCHER (apague estas linhas antes de enviar, se preferir)',
    '# ---------------------------------------------------------------',
    '# Data......: dia/mês/ano. Exemplo: 25/12/2026',
    '# Descrição.: texto livre. Exemplo: Farmácia São João',
    '# Tipo......: entrada, saida, investimento ou resgate',
    '# Pagamento.: Dinheiro (inclui débito, pix e boleto) ou Cartão',
    '# Cartão....: preencha SÓ quando o pagamento for Cartão',
    '# Valor.....: sempre positivo. Exemplo: 1234,56',
    '#',
    '# Não precisa preencher o mês da fatura: o app calcula sozinho,',
    '# a partir da data da compra e do fechamento do cartão.',
    '#',
    '# CATEGORIAS DE SAÍDA:',
    ...catSaida.map(c => `#   - ${c}`),
    '#',
    '# CATEGORIAS DE ENTRADA:',
    ...catEntrada.map(c => `#   - ${c}`),
    '#',
    '# CATEGORIAS DE INVESTIMENTO E RESGATE:',
    ...(categoriesByType?.[TYPES.INVESTIMENTO] || []).map(c => `#   - ${c}`)
  ];

  if (cards.length) {
    linhas.push('#', '# SEUS CARTÕES CADASTRADOS:', ...cards.map(c => `#   - ${c.name}`));
  }

  return linhas.join('\n');
};

// Dispara o download de um texto como arquivo
// Sem `mime`, é a planilha CSV (com BOM, para o Excel acertar os acentos).
// Com `mime` (ex.: o backup em JSON), grava o texto puro, sem BOM.
export const downloadText = (filename, content, mime) => {
  const BOM = '\uFEFF';
  const blob = mime
    ? new Blob([content], { type: `${mime};charset=utf-8` })
    : new Blob([BOM + content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
