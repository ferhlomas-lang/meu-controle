import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';

// Configuração do Firebase.
// Estes valores não são segredo: identificam o projeto e ficam visíveis em qualquer app
// web do Firebase. Quem protege os dados são as regras do Firestore e a allowlist.
const firebaseConfig = {
  apiKey: "AIzaSyCDdRnuLDjk8cqylcY0SQ2yD373tf1BaP8",
  authDomain: "meu-fincontrol.firebaseapp.com",
  projectId: "meu-fincontrol",
  storageBucket: "meu-fincontrol.firebasestorage.app",
  messagingSenderId: "322071498516",
  appId: "1:322071498516:web:d11746cee1282fd601fc01",
  measurementId: "G-M7H3CRFQWX"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Cache offline: os dados ficam disponíveis mesmo sem internet e sincronizam ao reconectar
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
// Cloud Functions (usadas como proxy seguro para a IA, guardando a chave no servidor)
export const functions = getFunctions(app, 'southamerica-east1');

// Caminho da base de dados por utilizador.
// Precisa bater exatamente com o match de firestore.rules — qualquer outro caminho
// resulta em permissão negada.
export const getDbPath = (userId, collectionName = 'transactions') =>
  `users/${userId}/${collectionName}`;
