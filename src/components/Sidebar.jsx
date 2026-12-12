import { LayoutDashboard, List, CreditCard, Wallet, LogOut, Settings, Landmark } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Início', icon: LayoutDashboard },
  { id: 'transactions', label: 'Lançamentos', shortLabel: 'Lançamentos', icon: List },
  { id: 'accounts', label: 'Contas e Saldos', shortLabel: 'Contas', icon: Landmark },
  { id: 'cards', label: 'Cartões e Faturas', shortLabel: 'Cartões', icon: CreditCard },
  { id: 'settings', label: 'Configurações', shortLabel: 'Ajustes', icon: Settings }
];

export default function Sidebar({ activeTab, onTabChange, user, onLogout }) {
  return (
    <>
      {/* Barra lateral (desktop/tablet) */}
      <aside className="hidden md:flex w-64 bg-slate-900 text-white flex-col min-h-screen print:hidden">
        <div className="p-6 flex items-center gap-3 border-b border-slate-800">
          <div className="bg-emerald-500 p-2 rounded-lg">
            <Wallet size={24} className="text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">FinControl</h1>
        </div>
        <nav className="p-4 flex-1 flex flex-col gap-2">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => onTabChange(id)}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors whitespace-nowrap ${
                activeTab === id
                  ? 'bg-emerald-600 text-white font-medium'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon size={20} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3 overflow-hidden">
            {user?.photoURL ? (
              <img src={user.photoURL} alt="Perfil" className="w-8 h-8 rounded-full border border-slate-700" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-emerald-400 font-bold">
                {user?.email ? user.email.charAt(0).toUpperCase() : 'A'}
              </div>
            )}
            <div className="flex flex-col">
              <span className="text-sm font-medium text-white truncate w-24">
                {user?.displayName || 'Usuário'}
              </span>
              <div className="flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                <span className="text-[10px] text-slate-400">Sincronizado</span>
              </div>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors"
            title="Sair"
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      {/* Barra superior (celular) */}
      <header className="md:hidden bg-slate-900 text-white flex items-center justify-between px-4 py-3 print:hidden">
        <div className="flex items-center gap-2.5">
          <div className="bg-emerald-500 p-1.5 rounded-lg">
            <Wallet size={20} className="text-white" />
          </div>
          <h1 className="text-lg font-bold tracking-tight">FinControl</h1>
        </div>
        <div className="flex items-center gap-3">
          {user?.photoURL ? (
            <img src={user.photoURL} alt="Perfil" className="w-7 h-7 rounded-full border border-slate-700" />
          ) : (
            <div className="w-7 h-7 rounded-full bg-slate-800 flex items-center justify-center text-emerald-400 font-bold text-sm">
              {user?.email ? user.email.charAt(0).toUpperCase() : 'A'}
            </div>
          )}
          <button
            onClick={onLogout}
            className="p-2 text-slate-400 hover:text-red-400 rounded-lg transition-colors"
            title="Sair"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      {/* Navegação inferior (celular) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-slate-900 border-t border-slate-800 flex print:hidden pb-[env(safe-area-inset-bottom)]">
        {NAV_ITEMS.map(({ id, shortLabel, icon: Icon }) => (
          <button
            key={id}
            onClick={() => onTabChange(id)}
            className={`flex-1 flex flex-col items-center gap-1 py-2.5 transition-colors ${
              activeTab === id ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            <Icon size={22} />
            <span className="text-[10px] font-medium">{shortLabel}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
