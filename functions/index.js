const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

initializeApp();

// A chave fica guardada no Secret Manager do Google, nunca no código nem no navegador.
// Para definir: firebase functions:secrets:set GEMINI_API_KEY
const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

// Modelos em ordem de preferência: se um for descontinuado (404), tenta o seguinte.
// A queda é sempre de estável para estável. 'gemini-flash-latest' é um alias que a Google
// troca sozinha e pode apontar para um modelo em preview, por isso fica como último recurso.
//
// ATENÇÃO: esta lista é espelhada em src/services/gemini.js (usada só no modo 'direct').
// Ao mudar aqui, mude lá também.
const MODELS = [
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest'
];

const geminiUrl = (model, key) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;

// Máximo de chamadas à IA por usuário, por dia
const LIMITE_DIARIO_POR_USUARIO = 100;

// Confere se o e-mail do usuário está na coleção 'allowlist' (mesma regra do app)
async function isAllowed(email) {
  if (!email) return false;
  const snap = await getFirestore().doc(`allowlist/${email.toLowerCase()}`).get();
  return snap.exists;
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
    // memória mínima: esta função só encaminha texto, não precisa de mais
    memory: '256MiB',
    timeoutSeconds: 120
  },
  async (request) => {
    // 1. Só usuários autenticados e autorizados podem usar a IA
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'É preciso iniciar sessão para usar a IA.');
    }
    const email = request.auth.token.email;
    if (!(await isAllowed(email))) {
      throw new HttpsError('permission-denied', 'Este e-mail não está autorizado a usar o aplicativo.');
    }

    // 1b. Limite diário por usuário — trava final contra consumo inesperado
    await checkAndCountUsage(request.auth.uid);

    // 2. Validação básica do payload
    const payload = request.data?.payload;
    if (!payload || !Array.isArray(payload.contents)) {
      throw new HttpsError('invalid-argument', 'Payload inválido.');
    }
    // Limite de tamanho para conter custos (aprox. 1 MB de texto)
    if (JSON.stringify(payload).length > 1_000_000) {
      throw new HttpsError('invalid-argument', 'Conteúdo muito grande para processar.');
    }

    // 3. Chama o Gemini, tentando os modelos em ordem
    const key = GEMINI_API_KEY.value();
    const options = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    };

    let lastError = 'Falha desconhecida.';
    for (const model of MODELS) {
      const response = await fetch(geminiUrl(model, key), options);
      if (response.ok) return await response.json();

      let detail = '';
      try {
        const body = await response.json();
        detail = body?.error?.message || '';
      } catch { /* corpo sem JSON */ }
      lastError = `HTTP ${response.status}${detail ? ` — ${detail}` : ''}`;

      // 404 = modelo descontinuado, tenta o próximo. Outros erros param aqui.
      if (response.status !== 404) break;
    }

    console.error('Erro na chamada ao Gemini:', lastError);
    throw new HttpsError('internal', 'A IA não conseguiu responder agora. Tente novamente.');
  }
);
