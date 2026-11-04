import React from 'react';
import type { CurrencyCode, LanguageCode } from '../types/financial.ts';
import { translations } from '../services/i18n.ts';
import { Plus, Sun, Moon, Globe, LogOut } from 'lucide-react';

export type Tab = 'dashboard' | 'transactions' | 'recurring' | 'budgets' | 'insights';

interface HeaderProps {
  currentTab: Tab;
  setCurrentTab: (tab: Tab) => void;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  lang: LanguageCode;
  setLang: (l: LanguageCode) => void;
  darkMode: boolean;
  setDarkMode: (d: boolean) => void;
  onOpenNewTransaction: () => void;
  userEmail: string | null;
  onSignOut: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  setCurrentTab,
  currency,
  setCurrency,
  lang,
  setLang,
  darkMode,
  setDarkMode,
  onOpenNewTransaction,
  userEmail,
  onSignOut,
}) => {
  const t = translations[lang];
  const isPt = lang === 'pt';

  const tabs: { id: Tab; label: string }[] = [
    { id: 'dashboard', label: t.navDashboard },
    { id: 'transactions', label: t.navTransactions },
    { id: 'recurring', label: isPt ? 'Recorrentes' : 'Recurring' },
    { id: 'budgets', label: t.navBudgets },
    { id: 'insights', label: t.navInsights },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#090a0f]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <button
          onClick={() => setCurrentTab('dashboard')}
          className="flex items-center gap-2 group text-left cursor-pointer shrink-0"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center font-bold text-white">
            M
          </div>
          <span className="hidden sm:inline text-lg font-bold tracking-tight text-white group-hover:text-cyan-400 transition-colors">
            Mozi<span className="text-cyan-400">Cash</span>
          </span>
        </button>

        <nav className="hidden lg:flex items-center gap-1" aria-label={isPt ? 'Seções' : 'Sections'}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setCurrentTab(tab.id)}
              aria-current={currentTab === tab.id ? 'page' : undefined}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                currentTab === tab.id ? 'bg-white/10 text-cyan-300' : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="bg-[#12141c] text-xs text-slate-300 border border-white/10 rounded-lg px-2 py-1.5 cursor-pointer hover:border-cyan-500/50 focus:outline-none focus:border-cyan-500"
              title={isPt ? 'Moeda de exibição (não converte valores)' : 'Display currency (no conversion)'}
              aria-label={isPt ? 'Moeda' : 'Currency'}
            >
              <option value="BRL">R$</option>
              <option value="USD">US$</option>
              <option value="EUR">€</option>
              <option value="GBP">£</option>
            </select>

          <button
            onClick={() => setLang(lang === 'pt' ? 'en' : 'pt')}
            className="flex items-center gap-1 bg-[#12141c] hover:bg-white/10 text-slate-300 border border-white/10 text-xs px-2 py-1.5 rounded-lg cursor-pointer"
            title={isPt ? 'Mudar para inglês' : 'Switch to Portuguese'}
          >
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-semibold">{lang.toUpperCase()}</span>
          </button>

          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-1.5 rounded-lg bg-[#12141c] hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer"
            title={darkMode ? (isPt ? 'Modo claro' : 'Light mode') : isPt ? 'Modo escuro' : 'Dark mode'}
            aria-label={darkMode ? (isPt ? 'Ativar modo claro' : 'Switch to light mode') : isPt ? 'Ativar modo escuro' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-400" />}
          </button>

          <button
            onClick={onSignOut}
            className="p-1.5 rounded-lg bg-[#12141c] hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer"
            title={`${isPt ? 'Sair' : 'Sign out'}${userEmail ? ` (${userEmail})` : ''}`}
            aria-label={isPt ? 'Sair' : 'Sign out'}
          >
            <LogOut className="w-4 h-4" />
          </button>

          <button
            onClick={onOpenNewTransaction}
            className="flex items-center gap-1.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs sm:text-sm font-semibold px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg active:scale-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">{t.newEntry}</span>
          </button>
        </div>
      </div>

      <nav
        className="lg:hidden border-t border-white/5 px-2 py-2 flex gap-1 overflow-x-auto bg-[#0c0e14]"
        aria-label={isPt ? 'Seções' : 'Sections'}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setCurrentTab(tab.id)}
            aria-current={currentTab === tab.id ? 'page' : undefined}
            className={`text-xs py-1 px-2.5 rounded whitespace-nowrap cursor-pointer ${
              currentTab === tab.id ? 'text-cyan-400 font-bold bg-white/5' : 'text-slate-400 font-medium'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>
    </header>
  );
};
