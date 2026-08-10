import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';

// Diálogo de confirmação genérico com opções personalizáveis.
// Quando 'requireText' é informado, o usuário precisa digitar exatamente aquela
// palavra para liberar os botões — usado em ações destrutivas e irreversíveis.
export default function ConfirmDialog({
  open, title, message, options, onSelect, onCancel, requireText, danger
}) {
  // O App só monta este componente quando há uma confirmação pendente, então o
  // campo já nasce vazio a cada abertura — não é preciso limpá-lo manualmente.
  const [texto, setTexto] = useState('');

  if (!open) return null;

  const styles = {
    danger: 'bg-red-600 hover:bg-red-700 text-white',
    primary: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    neutral: 'bg-slate-100 hover:bg-slate-200 text-slate-700'
  };

  const liberado = !requireText || texto.trim().toUpperCase() === requireText.toUpperCase();

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-900/50 print:hidden" onClick={onCancel}>
      <div
        className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {danger && (
          <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mb-4">
            <AlertTriangle size={24} className="text-red-600" />
          </div>
        )}

        <h3 className="text-lg font-bold text-slate-800 mb-2">{title}</h3>
        <div className="text-sm text-slate-500 mb-5 whitespace-pre-line">{message}</div>

        {requireText && (
          <div className="mb-5">
            <label className="block text-xs font-medium text-slate-600 mb-2">
              Para confirmar, digite <strong className="text-red-600 font-mono">{requireText}</strong> abaixo:
            </label>
            <input
              type="text"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              autoFocus
              autoComplete="off"
              placeholder={requireText}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-xl p-3 outline-none focus:border-red-400 focus:ring-1 focus:ring-red-400 font-mono tracking-wide"
            />
          </div>
        )}

        <div className="flex flex-col gap-2">
          {options.map(opt => (
            <button
              key={opt.value}
              onClick={() => onSelect(opt.value)}
              disabled={!liberado}
              className={`w-full py-2.5 px-4 rounded-xl text-sm font-medium transition-colors disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed ${styles[opt.style] || styles.neutral}`}
            >
              {opt.label}
            </button>
          ))}
          <button
            onClick={onCancel}
            className="w-full py-2.5 px-4 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-50 transition-colors"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
