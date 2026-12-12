import { writeBatch, doc } from 'firebase/firestore';
import { db } from '../firebase';

// O Firestore aceita no máximo 500 operações por lote — 400 deixa margem.
// Todas as exclusões em massa do app passam por aqui, para que nenhuma delas
// estoure o limite quando a coleção crescer.
const TAMANHO_DO_LOTE = 400;

export const deleteIdsInBatches = async (collectionPath, ids) => {
  for (let i = 0; i < ids.length; i += TAMANHO_DO_LOTE) {
    const batch = writeBatch(db);
    ids.slice(i, i + TAMANHO_DO_LOTE).forEach(id => batch.delete(doc(db, collectionPath, id)));
    await batch.commit();
  }
  return ids.length;
};
