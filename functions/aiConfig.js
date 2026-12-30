// Configuração da IA por tarefa. Fica separada do index.js para poder ser testada
// sem subir a função.
//
// O navegador diz QUAL tarefa quer ('extract' ou 'insights'); quem escolhe modelo e nível
// de raciocínio é sempre o servidor. Assim ninguém consegue, pelo navegador, pedir um
// modelo mais caro.
//
// Por que isso importa para a velocidade: os modelos Gemini 3.x "pensam" antes de
// responder. O Gemini 3.5 Flash pensa no nível MÉDIO por padrão, o que faz um
// preenchimento simples ("gastei 50 no mercado") levar vários segundos. Para extrair
// dados de uma frase curta, o Flash-Lite com raciocínio MÍNIMO é o recomendado pelo
// próprio Google e responde bem mais rápido.

// Em cada tarefa, os modelos vão em ordem de preferência: se um for descontinuado (404),
// tenta o seguinte. A queda é sempre de estável para estável.
const TAREFAS = {
  // Preenchimento inteligente: frase curta -> JSON. Velocidade é o que importa.
  extract: {
    modelos: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash'],
    raciocinio: 'minimal'
  },
  // Dicas do mês: precisa de um pouco de análise, mas não de raciocínio profundo.
  insights: {
    modelos: ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    raciocinio: 'low'
  }
};

// Sem tarefa informada (versão antiga do site ainda aberta em algum aparelho): trata como
// dicas, que é o caso que aguenta um modelo mais lento.
exports.configDaTarefa = (tarefa) => TAREFAS[tarefa] || TAREFAS.insights;

exports.TAREFAS_VALIDAS = Object.keys(TAREFAS);

// Monta o corpo enviado ao Gemini: o que veio do navegador + o nível de raciocínio.
// Não altera o objeto recebido.
exports.montarPedido = (payload, raciocinio) => ({
  ...payload,
  generationConfig: {
    ...(payload.generationConfig || {}),
    thinkingConfig: { thinkingLevel: raciocinio }
  }
});

// Versão sem o nível de raciocínio, para o caso raro de um modelo recusar o campo (400).
exports.semRaciocinio = (pedido) => {
  const { thinkingConfig, ...resto } = pedido.generationConfig || {};
  void thinkingConfig;
  return { ...pedido, generationConfig: resto };
};

// O erro 400 é por causa do campo de raciocínio?
exports.erroDeRaciocinio = (status, detalhe) =>
  status === 400 && /thinking/i.test(detalhe || '');
