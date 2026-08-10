import { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, doc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { db, getDbPath } from '../firebase';
import { CATEGORIES as DEFAULT_CATEGORIES } from '../constants';

// Categorias personalizadas do usuário: { id, type, name }
export function useCategories(user) {
  const [customCategories, setCustomCategories] = useState([]);

  useEffect(() => {
    if (!user) return;
    const ref = collection(db, getDbPath(user.uid, 'categories'));
    const unsubscribe = onSnapshot(ref, (snapshot) => {
      const data = [];
      snapshot.forEach(d => data.push({ id: d.id, ...d.data() }));
      data.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setCustomCategories(data);
    }, (error) => {
      console.error("Erro ao buscar categorias:", error);
    });
    return () => {
      unsubscribe();
      setCustomCategories([]);
    };
  }, [user]);

  const addCategory = useCallback(async (type, name) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    const id = crypto.randomUUID();
    await setDoc(doc(db, getDbPath(user.uid, 'categories'), id), { id, type, name });
  }, [user]);

  const removeCategory = useCallback(async (id) => {
    if (!user) throw new Error('Sem sessão iniciada.');
    await deleteDoc(doc(db, getDbPath(user.uid, 'categories'), id));
  }, [user]);

  // Padrão + personalizadas, com 'Outros' sempre no fim
  const categoriesByType = useMemo(() => {
    const result = {};
    Object.keys(DEFAULT_CATEGORIES).forEach(type => {
      const defaults = DEFAULT_CATEGORIES[type];
      const custom = customCategories
        .filter(c => c.type === type)
        .map(c => c.name)
        .filter(n => n && !defaults.includes(n));
      const base = defaults.filter(c => c !== 'Outros');
      result[type] = [...base, ...custom, 'Outros'];
    });
    return result;
  }, [customCategories]);

  // Apaga todas as categorias personalizadas (as padrão do app continuam existindo)
  const deleteAllCategories = useCallback(async () => {
    if (!user) throw new Error('Sem sessão iniciada.');
    await Promise.all(
      customCategories.map(c => deleteDoc(doc(db, getDbPath(user.uid, 'categories'), c.id)))
    );
    return customCategories.length;
  }, [user, customCategories]);

  return { customCategories, categoriesByType, addCategory, removeCategory, deleteAllCategories };
}
