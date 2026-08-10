// Diálogo de confirmação genérico com opções personalizáveis
export default function ConfirmDialog({ open, title, message, options, onSelect, onCancel }) {
  if (!open) return null;

  const styles = {
    danger: 'bg-red-600 hover:bg-red-700 text-white',
    primary: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    neutral: 'bg-slate-100 hover:bg-slate-200 text-slate-700'
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-900/50 print:hidden" onClick={onCancel}>
      <div
        className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold text-slate-800 mb-2">{title}</h3>
        <p className="text-sm text-slate-500 mb-6">{message}</p>
        <div className="flex flex-col gap-2">
          {options.map(opt => (
            <button
              key={opt.value}
              onClick={() => onSelect(opt.value)}
              className={`w-full py-2.5 px-4 rounded-xl text-sm font-medium transition-colors ${styles[opt.style] || styles.neutral}`}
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
