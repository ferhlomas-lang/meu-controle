import { CheckCircle2, XCircle, Info } from 'lucide-react';

// Notificação flutuante (sucesso / erro / info)
export default function Toast({ toast }) {
  if (!toast) return null;

  const styles = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-red-600 text-white',
    info: 'bg-slate-800 text-white'
  };
  const Icon = toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? XCircle : Info;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] print:hidden">
      <div className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${styles[toast.type] || styles.info}`}>
        <Icon size={18} />
        {toast.message}
      </div>
    </div>
  );
}
