import { useState, useEffect, useCallback } from 'react';
import { collection, doc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { db, getDbPath } from '../firebase';

// Orçamentos mensais por categoria (apenas saídas): { id: <categoria>, category, amount }
export function useBudgets(user) {
  const [budgets, setBudgets] = useState([]);

  useEffect(() => {
    if (!user) return;
    const ref = collection(db, getDbPath(user.uid, 'budgets'));
    const unsubscribe = onSnapshot(ref, (snapshot) => {
      const data = [];
      snapshot.forEach(d => data.push({ id: d.id, ...d.data() }));
      setBudgets(data);
    }, (error) => {
      console.error("Erro ao buscar orçamentos:", error);
    });
    return () => {
      unsubscribe();
      setBudgets([]);
    };
  }, [user]);

  // amount > 0 grava/atualiza; amount vazio ou 0 remove o orçamento
  const saveBudget = useCallback(async (category, amount) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    const ref = doc(db, getDbPath(user.uid, 'budgets'), category);
    if (amount && amount > 0) {
      await setDoc(ref, { category, amount });
    } else {
      await deleteDoc(ref);
    }
  }, [user]);

  // Apaga todos os orçamentos definidos
  const deleteAllBudgets = useCallback(async () => {
    if (!user) throw new Error('Sem sessão iniciada.');
    await Promise.all(
      budgets.map(b => deleteDoc(doc(db, getDbPath(user.uid, 'budgets'), b.id)))
    );
    return budgets.length;
  }, [user, budgets]);

  return { budgets, saveBudget, deleteAllBudgets };
}
