import { TYPES, CATEGORIES } from '../constants';

// --- Integração Gemini API ---
// ATENÇÃO: qualquer chave colocada aqui fica visível a quem abrir o site (o código roda no navegador).
// O ideal é criar uma Cloud Function no Firebase que guarda a chave no servidor e repassa a resposta.
const apiKey = "REMOVIDA-DO-HISTORICO";
// Modelos em ordem de preferência: se um for descontinuado (404), tenta o seguinte
const MODELS = ['gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3-flash-preview', 'gemini-3.1-flash-lite'];
const geminiUrl = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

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

// Chama a API tentando os modelos na ordem definida; em 404 (modelo descontinuado), passa ao próximo
const callGemini = async (payload) => {
  const options = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  };
  let lastError;
  for (const model of MODELS) {
    try {
      return await fetchWithRetry(geminiUrl(model), options);
    } catch (error) {
      lastError = error;
      if (!error.message?.startsWith('HTTP 404')) throw error;
    }
  }
  throw lastError;
};

export const generateInsights = async ({ incomes, expenses, summary }) => {
  const prompt = `Você é um consultor financeiro. Analise este resumo financeiro de um mês:
  Entradas: ${incomes}. Saídas: ${expenses}.
  Transações: ${summary || "Nenhuma transação registada ainda."}.
  Forneça 3 dicas curtas, práticas e motivadoras em português do Brasil sobre como melhorar a saúde financeira com base nestes dados. Formate em tópicos curtos.`;

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    systemInstruction: { parts: [{ text: "Seja conciso, prestativo e evite jargões complexos." }] }
  };
  const data = await callGemini(payload);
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

  const data = await callGemini(payload);

  const jsonText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  return jsonText ? JSON.parse(jsonText) : null;
};
