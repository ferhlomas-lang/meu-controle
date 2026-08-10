import { useState } from 'react';
import { X, Plus, Trash2, Loader2, Tags } from 'lucide-react';
import { TYPES, CATEGORIES as DEFAULT_CATEGORIES } from '../constants';

const TYPE_LABELS = {
  [TYPES.ENTRADA]: 'Entrada',
  [TYPES.SAIDA]: 'Saída',
  [TYPES.INVESTIMENTO]: 'Investimento',
  [TYPES.RESGATE]: 'Resgate'
};

// Gestão de categorias: as padrão são fixas; as personalizadas podem ser adicionadas/removidas
export default function CategoryManagerModal({
  initialType, customCategories, addCategory, removeCategory, onClose, showToast
}) {
  const [type, setType] = useState(initialType || TYPES.SAIDA);
  const [newName, setNewName] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const defaults = DEFAULT_CATEGORIES[type];
  const customOfType = customCategories.filter(c => c.type === type);

  const handleAdd = async () => {
    const name = newName.trim();
    if (!name) return;
    const exists = defaults.some(c => c.toLowerCase() === name.toLowerCase())
      || customOfType.some(c => c.name.toLowerCase() === name.toLowerCase());
    if (exists) {
      showToast('Esta categoria já existe.', 'error');
      return;
    }
    setIsSaving(true);
    try {
      await addCategory(type, name);
      showToast(`Categoria "${name}" adicionada!`, 'success');
      setNewName('');
    } catch (error) {
      console.error("Erro ao adicionar categoria:", error);
      showToast('Erro ao adicionar a categoria.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemove = async (cat) => {
    try {
      await removeCategory(cat.id);
      showToast(`Categoria "${cat.name}" removida.`, 'success');
    } catch (error) {
      console.error("Erro ao remover categoria:", error);
      showToast('Erro ao remover a categoria.', 'error');
    }
  };

  const inputClass = "p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500";

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50 print:hidden" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Tags size={20} className="text-emerald-500" />
            Gerenciar Categorias
          </h3>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-1.5 mb-4">
          <label className="text-sm font-medium text-slate-600">Tipo de lançamento</label>
          <select value={type} onChange={(e) => setType(e.target.value)} className={inputClass}>
            {Object.entries(TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>

        <div className="flex gap-2 mb-4">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            placeholder="Nome da nova categoria"
            className={`${inputClass} flex-1`}
          />
          <button
            onClick={handleAdd}
            disabled={isSaving || !newName.trim()}
            className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-medium px-4 rounded-xl transition-colors shadow-sm flex items-center gap-1.5"
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
            Adicionar
          </button>
        </div>

        <div className="overflow-y-auto flex-1 space-y-1.5 pr-1">
          {customOfType.length > 0 && (
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wide pt-1">Personalizadas</p>
          )}
          {customOfType.map(cat => (
            <div key={cat.id} className="flex justify-between items-center bg-emerald-50/60 border border-emerald-100 rounded-lg px-3 py-2">
              <span className="text-sm text-slate-700">{cat.name}</span>
              <button
                onClick={() => handleRemove(cat)}
                className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                title="Remover"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}

          <p className="text-xs font-bold text-slate-400 uppercase tracking-wide pt-3">Padrão</p>
          {defaults.map(cat => (
            <div key={cat} className="flex justify-between items-center bg-slate-50 rounded-lg px-3 py-2">
              <span className="text-sm text-slate-500">{cat}</span>
              <span className="text-[10px] text-slate-300 font-medium">fixa</span>
            </div>
          ))}
        </div>

        <p className="text-xs text-slate-400 mt-4">
          Remover uma categoria personalizada não altera os lançamentos já feitos com ela.
        </p>
      </div>
    </div>
  );
}
