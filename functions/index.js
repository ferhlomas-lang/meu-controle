const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const {
  configDaTarefa, montarPedido, semRaciocinio, erroDeRaciocinio
} = require('./aiConfig');

initializeApp();

// A chave fica guardada no Secret Manager do Google, nunca no código nem no navegador.
// Para definir: firebase functions:secrets:set GEMINI_API_KEY
const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

// Os modelos e o nível de raciocínio de cada tarefa ficam em ./aiConfig.js.
// O modo 'direct' do navegador (só desenvolvimento) tem a sua própria lista em
// src/services/gemini.js — ao trocar modelos lá, confira aqui também.

const geminiUrl = (model, key) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;

// Máximo de chamadas à IA por usuário, por dia
const LIMITE_DIARIO_POR_USUARIO = 100;

// Confere se o e-mail do usuário está na coleção 'allowlist' (mesma regra do app).
// O "sim" fica guardado por 10 minutos na memória da instância, para não ler o Firestore
// a cada clique. O "não" nunca é guardado: liberar alguém vale na hora.
const AUTORIZADOS = new Map(); // email -> validade (ms)
const VALIDADE_AUTORIZACAO = 10 * 60 * 1000;

async function isAllowed(email) {
  if (!email) return false;
  const chave = email.toLowerCase();
  if ((AUTORIZADOS.get(chave) || 0) > Date.now()) return true;
  const snap = await getFirestore().doc(`allowlist/${chave}`).get();
  if (snap.exists) AUTORIZADOS.set(chave, Date.now() + VALIDADE_AUTORIZACAO);
  return snap.exists;
}

// Primeira chamada desta instância? Vai para o log, para separar a demora de "acordar"
// a função da demora da IA.
let instanciaNova = true;

// Chama o Gemini tentando os modelos da tarefa em ordem.
// Devolve { data, modelo }; em falha, lança HttpsError.
async function chamarGemini(payload, tarefa, key) {
  const { modelos, raciocinio } = configDaTarefa(tarefa);
  let lastError = 'Falha desconhecida.';

  for (const model of modelos) {
    let pedido = montarPedido(payload, raciocinio);
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const response = await fetch(geminiUrl(model, key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pedido)
      });
      if (response.ok) return { data: await response.json(), modelo: model };

      let detail = '';
      try {
        const body = await response.json();
        detail = body?.error?.message || '';
      } catch { /* corpo sem JSON */ }
      lastError = `${model}: HTTP ${response.status}${detail ? ` — ${detail}` : ''}`;

      // Modelo que não aceita o nível de raciocínio: tenta de novo sem ele
      if (tentativa === 0 && erroDeRaciocinio(response.status, detail)) {
        pedido = semRaciocinio(pedido);
        continue;
      }
      break;
    }
    // 404 = modelo descontinuado, tenta o próximo. Outros erros param aqui.
    if (!lastError.includes('HTTP 404')) break;
  }

  console.error('Erro na chamada ao Gemini:', lastError);
  throw new HttpsError('internal', 'A IA não conseguiu responder agora. Tente novamente.');
}

// Conta as chamadas do dia e bloqueia ao passar do limite.
// Roda dentro de uma transação para funcionar mesmo com chamadas simultâneas.
async function checkAndCountUsage(uid) {
  const hoje = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const ref = getFirestore().doc(`aiUsage/${uid}_${hoje}`);

  await getFirestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const usado = snap.exists ? (snap.data().count || 0) : 0;

    if (usado >= LIMITE_DIARIO_POR_USUARIO) {
      throw new HttpsError(
        'resource-exhausted',
        `Você atingiu o limite de ${LIMITE_DIARIO_POR_USUARIO} usos da IA por dia. Tente novamente amanhã.`
      );
    }

    tx.set(ref, {
      uid,
      dia: hoje,
      count: usado + 1,
      // Campo para uma regra de expiração automática (TTL) no Firestore, se quiser ativar
      expiraEm: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    }, { merge: true });
  });
}

exports.callGemini = onCall(
  {
    region: 'southamerica-east1',
    secrets: [GEMINI_API_KEY],
    cors: true,
    // --- Travas de custo ---
    // maxInstances: teto de execuções simultâneas, mesmo sob abuso
    maxInstances: 5,
    // minInstances 0: nada fica "ligado" parado, então sem custo ocioso
    minInstances: 0,
    // 512 MiB: no Cloud Functions a CPU acompanha a memória. Com 256 MiB a função
    // acordava devagar; 512 MiB continua dentro da cota gratuita para uso pessoal.
    memory: '512MiB',
    timeoutSeconds: 120
  },
  async (request) => {
    const inicio = Date.now();
    const fria = instanciaNova;
    instanciaNova = false;

    // 1. Só usuários autenticados e autorizados podem usar a IA
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'É preciso iniciar sessão para usar a IA.');
    }
    const email = request.auth.token.email;
    if (!(await isAllowed(email))) {
      throw new HttpsError('permission-denied', 'Este e-mail não está autorizado a usar o aplicativo.');
    }

    // 1a. Aquecimento: o app chama isto quando a pessoa começa a digitar, para a função
    // já estar acordada quando o pedido de verdade chegar. Não conta no limite diário
    // nem chama a IA.
    if (request.data?.warmup) {
      console.log(JSON.stringify({ evento: 'aquecimento', fria, ms: Date.now() - inicio }));
      return { ok: true };
    }

    // 2. Validação básica do payload
    const payload = request.data?.payload;
    if (!payload || !Array.isArray(payload.contents)) {
      throw new HttpsError('invalid-argument', 'Payload inválido.');
    }
    // Limite de tamanho para conter custos (aprox. 1 MB de texto)
    if (JSON.stringify(payload).length > 1_000_000) {
      throw new HttpsError('invalid-argument', 'Conteúdo muito grande para processar.');
    }
    const tarefa = request.data?.task;

    // 3. Limite diário e chamada à IA em paralelo, para a conferência do limite não
    // somar tempo de espera. Se o limite estourou, a resposta da IA é descartada — no
    // pior caso, uma chamada a mais por dia além das 100.
    const inicioIA = Date.now();
    const ia = chamarGemini(payload, tarefa, GEMINI_API_KEY.value());
    ia.catch(() => { /* tratado abaixo; evita aviso de promessa sem tratamento */ });

    await checkAndCountUsage(request.auth.uid);
    const { data, modelo } = await ia;

    console.log(JSON.stringify({
      evento: 'ia', tarefa: tarefa || '(nenhuma)', modelo, fria,
      msIA: Date.now() - inicioIA, msTotal: Date.now() - inicio
    }));
    return data;
  }
);
