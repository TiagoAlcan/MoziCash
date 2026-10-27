import React from 'react';
import { Wallet, Plus, Moon, Sun, Globe } from 'lucide-react';
import { CurrencyCode, SUPPORTED_CURRENCIES } from '../types/finance';

interface NavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  isDark: boolean;
  setIsDark: (dark: boolean) => void;
  onOpenNewTransaction: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  setCurrentTab,
  currency,
  setCurrency,
  isDark,
  setIsDark,
  onOpenNewTransaction,
}) => {
  const navItems = [
    { id: 'dashboard', label: 'Visão Geral' },
    { id: 'transactions', label: 'Lançamentos' },
    { id: 'budgets', label: 'Orçamentos & Alertas' },
    { id: 'assistant', label: 'Chat & Voz IA' },
    { id: 'insights', label: 'Insights de Economia' },
    { id: 'reports', label: 'Relatórios & Exportação' },
  ];

  return (
    <header className="no-print border-b border-slate-800 bg-[#0c0e14]/90 backdrop-blur-md sticky top-0 z-40 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
            <Wallet className="w-5 h-5" />
          </div>
          <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">
            Gestor Financeiro
          </span>
        </div>

        {/* Zone 2: Navigation Links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-400">
          {navItems.map((item) => {
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setCurrentTab(item.id)}
                className={`transition-colors whitespace-nowrap py-1 relative ${
                  isActive
                    ? 'text-sky-400 font-semibold'
                    : 'hover:text-slate-200'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-400 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Actions (Currency, Theme, New Transaction) */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Currency selector */}
          <div className="relative flex items-center bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300">
            <Globe className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              aria-label="Selecionar Moeda"
              className="bg-transparent border-none text-slate-200 focus:outline-none cursor-pointer pr-1 font-mono"
            >
              {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                <option key={c.code} value={c.code} className="bg-slate-900 text-slate-200">
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>

          {/* Theme toggle */}
          <button
            onClick={() => setIsDark(!isDark)}
            aria-label="Alternar tema"
            className="p-2 rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-100 transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Primary CTA */}
          <button
            onClick={onOpenNewTransaction}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Nova Transação</span>
          </button>
        </div>
      </div>

      {/* Mobile nav tab row */}
      <div className="lg:hidden flex overflow-x-auto px-4 py-2 border-t border-slate-800/80 gap-2 bg-[#090a0f] text-xs">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setCurrentTab(item.id)}
            className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
              currentTab === item.id
                ? 'bg-sky-500/10 text-sky-400 font-medium border border-sky-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </header>
  );
};
