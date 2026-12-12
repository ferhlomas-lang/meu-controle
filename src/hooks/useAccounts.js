import { useState, useEffect, useCallback } from 'react';
import { collection, doc, setDoc, deleteDoc, onSnapshot, writeBatch } from 'firebase/firestore';
import { db, getDbPath } from '../firebase';
import { deleteIdsInBatches } from '../utils/firestore';

// Contas bancárias: { id, name, kind, initialBalance, balanceDate, color, isDefault }
// Transferências entre contas: { id, date, amount, fromAccountId, toAccountId, description }
// Ver src/utils/accounts.js para a regra do saldo.
export function useAccounts(user) {
  const [accounts, setAccounts] = useState([]);
  const [transfers, setTransfers] = useState([]);

  useEffect(() => {
    if (!user) return;
    const unsubA = onSnapshot(collection(db, getDbPath(user.uid, 'accounts')), (snapshot) => {
      const data = [];
      snapshot.forEach(d => data.push({ id: d.id, ...d.data() }));
      data.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setAccounts(data);
    }, (error) => console.error('Erro ao buscar contas:', error));

    const unsubT = onSnapshot(collection(db, getDbPath(user.uid, 'transfers')), (snapshot) => {
      const data = [];
      snapshot.forEach(d => data.push({ id: d.id, ...d.data() }));
      data.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      setTransfers(data);
    }, (error) => console.error('Erro ao buscar transferências:', error));

    return () => {
      unsubA();
      unsubT();
      setAccounts([]);
      setTransfers([]);
    };
  }, [user]);

  // Grava a conta. Se ela for marcada como principal, desmarca as outras no mesmo lote,
  // para nunca existirem duas principais.
  const saveAccount = useCallback(async (account) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    const id = account.id || crypto.randomUUID();
    const batch = writeBatch(db);
    batch.set(doc(db, getDbPath(user.uid, 'accounts'), id), { ...account, id });
    if (account.isDefault) {
      accounts
        .filter(a => a.id !== id && a.isDefault)
        .forEach(a => batch.set(doc(db, getDbPath(user.uid, 'accounts'), a.id), { ...a, isDefault: false }));
    }
    await batch.commit();
    return id;
  }, [user, accounts]);

  const deleteAccount = useCallback(async (id) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    await deleteDoc(doc(db, getDbPath(user.uid, 'accounts'), id));
  }, [user]);

  const saveTransfer = useCallback(async (transfer) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    const id = transfer.id || crypto.randomUUID();
    await setDoc(doc(db, getDbPath(user.uid, 'transfers'), id), { ...transfer, id });
  }, [user]);

  const deleteTransfer = useCallback(async (id) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    await deleteDoc(doc(db, getDbPath(user.uid, 'transfers'), id));
  }, [user]);

  // Usado pela exclusão geral em Configurações
  const deleteAllAccounts = useCallback(async () => {
    if (!user) throw new Error('Sem sessão iniciada.');
    await deleteIdsInBatches(getDbPath(user.uid, 'transfers'), transfers.map(t => t.id));
    return deleteIdsInBatches(getDbPath(user.uid, 'accounts'), accounts.map(a => a.id));
  }, [user, accounts, transfers]);

  return {
    accounts, transfers,
    saveAccount, deleteAccount, saveTransfer, deleteTransfer, deleteAllAccounts
  };
}
