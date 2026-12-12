import { useState, useEffect, useCallback } from 'react';
import { collection, doc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { db, getDbPath } from '../firebase';
import { deleteIdsInBatches } from '../utils/firestore';

// Cartões de crédito: { id, name, closingDay, dueDay, limit, color }
export function useCards(user) {
  const [cards, setCards] = useState([]);

  useEffect(() => {
    if (!user) return;
    const ref = collection(db, getDbPath(user.uid, 'cards'));
    const unsubscribe = onSnapshot(ref, (snapshot) => {
      const data = [];
      snapshot.forEach(d => data.push({ id: d.id, ...d.data() }));
      data.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setCards(data);
    }, (error) => {
      console.error("Erro ao buscar cartões:", error);
    });
    // Ao trocar/terminar sessão, cancela a subscrição e limpa os dados
    return () => {
      unsubscribe();
      setCards([]);
    };
  }, [user]);

  const saveCard = useCallback(async (card) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    const id = card.id || crypto.randomUUID();
    await setDoc(doc(db, getDbPath(user.uid, 'cards'), id), { ...card, id });
  }, [user]);

  const deleteCard = useCallback(async (id) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    await deleteDoc(doc(db, getDbPath(user.uid, 'cards'), id));
  }, [user]);

  // Apaga todos os cartões cadastrados. Ação irreversível.
  const deleteAllCards = useCallback(async () => {
    if (!user) throw new Error('Sem sessão iniciada.');
    return deleteIdsInBatches(getDbPath(user.uid, 'cards'), cards.map(c => c.id));
  }, [user, cards]);

  return { cards, saveCard, deleteCard, deleteAllCards };
}
