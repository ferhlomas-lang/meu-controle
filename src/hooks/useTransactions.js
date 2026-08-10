import { useState, useEffect, useCallback } from 'react';
import {
  collection, doc, onSnapshot, writeBatch, updateDoc, deleteDoc
} from 'firebase/firestore';
import { db, getDbPath } from '../firebase';

export function useTransactions(user) {
  const [transactions, setTransactions] = useState([]);

  useEffect(() => {
    if (!user) return;
    const txRef = collection(db, getDbPath(user.uid));
    const unsubscribe = onSnapshot(txRef, (snapshot) => {
      const data = [];
      snapshot.forEach(d => data.push({ id: d.id, ...d.data() }));
      data.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      setTransactions(data);
    }, (error) => {
      console.error("Erro ao buscar dados na nuvem:", error);
    });
    // Ao trocar/terminar sessão, cancela a subscrição e limpa os dados
    return () => {
      unsubscribe();
      setTransactions([]);
    };
  }, [user]);

  // Grava uma lista de transações de forma atómica (tudo ou nada)
  const addTransactions = useCallback(async (txList) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    const batch = writeBatch(db);
    txList.forEach(tx => {
      const id = tx.id || crypto.randomUUID();
      batch.set(doc(db, getDbPath(user.uid), id), { ...tx, id });
    });
    await batch.commit();
  }, [user]);

  const updateTransaction = useCallback(async (id, data) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    await updateDoc(doc(db, getDbPath(user.uid), id), data);
  }, [user]);

  const deleteTransaction = useCallback(async (id) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    await deleteDoc(doc(db, getDbPath(user.uid), id));
  }, [user]);

  // Apaga todas as parcelas de um lançamento parcelado/recorrente
  const deleteGroup = useCallback(async (groupId) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    const ids = transactions.filter(t => t.groupId === groupId).map(t => t.id);
    const batch = writeBatch(db);
    ids.forEach(id => batch.delete(doc(db, getDbPath(user.uid), id)));
    await batch.commit();
    return ids.length;
  }, [user, transactions]);

  // Apaga TODOS os lançamentos do usuário. Ação irreversível.
  // O Firestore aceita no máximo 500 operações por lote, então dividimos em blocos.
  const deleteAllTransactions = useCallback(async () => {
    if (!user) throw new Error('Sem sessão iniciada.');
    const ids = transactions.map(t => t.id);
    for (let i = 0; i < ids.length; i += 400) {
      const batch = writeBatch(db);
      ids.slice(i, i + 400).forEach(id => batch.delete(doc(db, getDbPath(user.uid), id)));
      await batch.commit();
    }
    return ids.length;
  }, [user, transactions]);

  return {
    transactions, addTransactions, updateTransaction,
    deleteTransaction, deleteGroup, deleteAllTransactions
  };
}
