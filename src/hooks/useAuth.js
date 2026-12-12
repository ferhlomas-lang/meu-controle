import { useState, useEffect } from 'react';
import {
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

// Verifica se o e-mail está na lista de autorizados (coleção 'allowlist' no Firestore).
// A segurança real é garantida pelas REGRAS do Firestore; esta checagem é para a experiência do usuário.
const isEmailAllowed = async (email) => {
  if (!email) return false;
  const snap = await getDoc(doc(db, 'allowlist', email.toLowerCase()));
  return snap.exists();
};

export function useAuth() {
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        setUser(null);
        setLoadingAuth(false);
        return;
      }
      try {
        const allowed = await isEmailAllowed(currentUser.email);
        if (allowed) {
          setAuthError(null);
          setUser(currentUser);
        } else {
          setAuthError(`O e-mail ${currentUser.email || '(sem e-mail)'} não está autorizado a usar este aplicativo.`);
          setUser(null);
          await signOut(auth);
        }
      } catch (error) {
        console.error("Erro ao validar acesso:", error);
        setAuthError('Não foi possível validar o seu acesso. Tente novamente.');
        setUser(null);
        await signOut(auth);
      }
      setLoadingAuth(false);
    });
    return () => unsubscribe();
  }, []);

  const loginGoogle = async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  };

  const logout = async () => {
    await signOut(auth);
  };

  return { user, loadingAuth, authError, loginGoogle, logout };
}
