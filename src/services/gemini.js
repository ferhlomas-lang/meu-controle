import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';
import { TYPES, CATEGORIES } from '../constants';

// --- Integração com a IA (Gemini) ---
//
// Existem dois modos de funcionamento, controlados pela variável VITE_AI_MODE:
//
//   'proxy'  (padrão, SEGURO)  → chama a Cloud Function 'callGemini'. A chave fica
//                                guardada no Secret Manager do Google e nunca chega
//                                ao navegador. A função também confere, no servidor,
//                                se o usuário está autenticado e na allowlist.
//
//   'direct' (só desenvolvimento) → chama a API do Google direto do navegador usando
//                                VITE_GEMINI_API_KEY. Prático para testar sem publicar
//                                a função, mas a chave fica visível no site.
//                                NUNCA publique o site neste modo.
//
const AI_MODE = import.meta.env.VITE_AI_MODE || 'proxy';
const localApiKey = import.meta.env.VITE_GEMINI_API_KEY || '';

// Modelos e nível de raciocínio por tarefa — só usados no modo 'direct'. No modo 'proxy'
// quem escolhe é a Cloud Function (functions/aiConfig.js). Ao mudar lá, confira aqui.
// 'extract' (preenchimento) usa o Flash-Lite com raciocínio mínimo: é o que deixa a
// Mágica rápida. 'insights' (dicas do mês) aceita um pouco mais de análise.
const TASKS = {
  extract: { models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash'], thinking: 'minimal' },
  insights: { models: ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'], thinking: 'low' }
};
const geminiUrl = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${localApiKey}`;

if (AI_MODE === 'direct' && import.meta.env.PROD) {
  console.warn(
    '[FinControl] A IA está em modo "direct" numa build de produção: a chave da API fica ' +
    'exposta a quem abrir o site. Use VITE_AI_MODE=proxy para publicar.'
  );
}

const fetchWithRetry = async (url, options, maxRetries = 4) => {
  const delays = [1000, 2000, 4000, 8000];
  for (let i = 0; i < maxRetries; i++) {
    let error;
    try {
      const response = await fetch(url, options);
      if (response.ok) return await response.json();
      let detail = '';
      try {
        const body = await response.json();
        detail = body?.error?.message || '';
      } catch { /* corpo sem JSON */ }
      error = new Error(`HTTP ${response.status}${detail ? ` — ${detail}` : ''}`);
      // Erros 4xx (chave inválida, bloqueio, modelo inexistente) não melhoram com nova tentativa
      if (response.status >= 400 && response.status < 500 && response.status !== 429) throw error;
    } catch (e) {
      error = e;
      if (e.message?.startsWith('HTTP 4')) throw e;
    }
    if (i === maxRetries - 1) throw error;
    await new Promise(res => setTimeout(res, delays[i]));
  }
};

// Modo 'direct': tenta os modelos na ordem definida; em 404 (descontinuado), passa ao próximo
const callGeminiDirect = async (payload, task) => {
  if (!localApiKey) {
    throw new Error('Chave da IA não configurada. Crie um arquivo .env com VITE_GEMINI_API_KEY.');
  }
  const { models, thinking } = TASKS[task] || TASKS.insights;
  const body = {
    ...payload,
    generationConfig: { ...(payload.generationConfig || {}), thinkingConfig: { thinkingLevel: thinking } }
  };
  const options = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  };
  let lastError;
  for (const model of models) {
    try {
      return await fetchWithRetry(geminiUrl(model), options);
    } catch (error) {
      lastError = error;
      if (!error.message?.startsWith('HTTP 404')) throw error;
    }
  }
  throw lastError;
};

// Modo 'proxy': a Cloud Function recebe o payload, adiciona a chave e devolve a resposta
const callGeminiProxy = async (payload, task) => {
  try {
    const fn = httpsCallable(functions, 'callGemini');
    const result = await fn({ payload, task });
    return result.data;
  } catch (error) {
    if (error.code === 'functions/not-found' || error.code === 'functions/internal') {
      throw new Error(
        'O serviço de IA ainda não foi publicado. Faça o deploy da Cloud Function ' +
        '(instruções em functions/README.md) ou use VITE_AI_MODE=direct.',
        { cause: error }
      );
    }
    throw error;
  }
};

const callGemini = (payload, task) =>
  AI_MODE === 'direct' ? callGeminiDirect(payload, task) : callGeminiProxy(payload, task);

// --- Aquecimento ---
// A Cloud Function "dorme" quando fica sem uso, e acordá-la leva alguns segundos.
// Chamamos isto quando a pessoa começa a digitar no Preenchimento Inteligente: enquanto
// ela escreve, a função acorda, e o clique em "Mágica" já encontra tudo pronto.
// Não chama a IA nem conta no limite diário. No máximo uma vez a cada 4 minutos.
let ultimoAquecimento = 0;
const INTERVALO_AQUECIMENTO = 4 * 60 * 1000;

export const warmupAI = () => {
  if (AI_MODE === 'direct') return;
  const agora = Date.now();
  if (agora - ultimoAquecimento < INTERVALO_AQUECIMENTO) return;
  ultimoAquecimento = agora;
  httpsCallable(functions, 'callGemini')({ warmup: true }).catch(() => {
    // Falhou (sem internet, função fora do ar): libera para tentar de novo depois
    ultimoAquecimento = 0;
  });
};

export const generateInsights = async ({ incomes, expenses, summary }) => {
  const prompt = `Você é um consultor financeiro. Analise este resumo financeiro de um mês:
  Entradas: R$ ${incomes}. Saídas de caixa: R$ ${expenses}.
  Observação: as saídas de caixa não incluem compras no cartão de crédito; essas compras
  saem do caixa quando a fatura é paga (lançamento "pagamento de fatura"). Não conte a
  mesma despesa duas vezes.
  Transações: ${summary || "Nenhuma transação registrada ainda."}.
  Forneça 3 dicas curtas, práticas e motivadoras em português do Brasil sobre como melhorar a saúde financeira com base nestes dados. Formate em tópicos curtos.`;

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    systemInstruction: { parts: [{ text: "Seja conciso, prestativo e evite jargões complexos." }] }
  };
  const data = await callGemini(payload, 'insights');
  return data.candidates?.[0]?.content?.parts?.[0]?.text || null;
};

export const smartFillTransaction = async (text, categories = CATEGORIES) => {
  const prompt = `Analise o seguinte texto e extraia os dados de uma transação financeira: "${text}".
  Identifique: tipo (entrada, saida, investimento, resgate), categoria (escolha a mais próxima), valor (número) e uma descrição curta.
  Categorias de entrada: ${categories[TYPES.ENTRADA].join(', ')}.
  Categorias de saída: ${categories[TYPES.SAIDA].join(', ')}.
  Categorias de investimento e resgate: ${categories[TYPES.INVESTIMENTO].join(', ')}.`;

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          type: { type: "STRING", enum: ["entrada", "saida", "investimento", "resgate"] },
          category: { type: "STRING" },
          amount: { type: "NUMBER" },
          description: { type: "STRING" }
        },
        required: ["type", "category", "amount", "description"]
      }
    }
  };

  const data = await callGemini(payload, 'extract');

  const jsonText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  return jsonText ? JSON.parse(jsonText) : null;
};
