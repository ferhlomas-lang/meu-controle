/* global __firebase_config, __app_id */
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';

// Configuração do Firebase
// SUBSTITUA AS CREDENCIAIS ABAIXO pelas do seu projeto Firebase real, se necessário.
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {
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
export const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// Caminho da base de dados por utilizador
export const getDbPath = (userId, collectionName = 'transactions') => {
  return typeof __app_id !== 'undefined'
    ? `artifacts/${appId}/users/${userId}/${collectionName}`
    : `users/${userId}/${collectionName}`;
};
