import React from 'react';
import { CurrencyCode, LanguageCode } from '../types/financial.ts';
import { translations } from '../services/i18n.ts';
import { Plus, Sun, Moon, Globe, DollarSign, Activity } from 'lucide-react';

interface HeaderProps {
  currentTab: 'dashboard' | 'transactions' | 'budgets' | 'insights';
  setCurrentTab: (tab: 'dashboard' | 'transactions' | 'budgets' | 'insights') => void;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  lang: LanguageCode;
  setLang: (l: LanguageCode) => void;
  darkMode: boolean;
  setDarkMode: (d: boolean) => void;
  onOpenNewTransaction: () => void;
  isBackendOnline: boolean;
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
  isBackendOnline,
}) => {
  const t = translations[lang];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#090a0f]/90 backdrop-blur-md transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark & Backend Status */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setCurrentTab('dashboard')}
            className="flex items-center gap-2 group text-left cursor-pointer focus:outline-none"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center font-bold text-white shadow-sm shadow-cyan-500/20">
              M
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-white group-hover:text-cyan-400 transition-colors">
                Mozi<span className="text-cyan-400">Cash</span>
              </span>
              <span className="hidden sm:inline-block ml-2 text-xs text-slate-400">
                · {t.tagline}
              </span>
            </div>
          </button>

          {/* Backend Status indicator */}
          <div
            title={isBackendOnline ? t.pythonBackendOnline : t.pythonBackendOffline}
            className={`hidden md:flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono border ${
              isBackendOnline
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
            }`}
          >
            <Activity className="w-3 h-3 animate-pulse" />
            <span>{isBackendOnline ? 'Python/SQLite' : 'Local'}</span>
          </div>
        </div>

        {/* Zone 2: Navigation Links */}
        <nav className="hidden lg:flex items-center gap-1">
          <button
            onClick={() => setCurrentTab('dashboard')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              currentTab === 'dashboard'
                ? 'bg-white/10 text-cyan-300'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {t.navDashboard}
          </button>
          <button
            onClick={() => setCurrentTab('transactions')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              currentTab === 'transactions'
                ? 'bg-white/10 text-cyan-300'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {t.navTransactions}
          </button>
          <button
            onClick={() => setCurrentTab('budgets')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              currentTab === 'budgets'
                ? 'bg-white/10 text-cyan-300'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {t.navBudgets}
          </button>
          <button
            onClick={() => setCurrentTab('insights')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              currentTab === 'insights'
                ? 'bg-white/10 text-cyan-300'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {t.navInsights}
          </button>
        </nav>

        {/* Zone 3: Controls (Currency, Lang, Theme, New Entry) */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Currency Selector */}
          <div className="relative">
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="bg-[#12141c] text-xs text-slate-300 border border-white/10 rounded-lg px-2.5 py-1.5 appearance-none cursor-pointer pr-6 hover:border-cyan-500/50 focus:outline-none focus:border-cyan-500 transition-colors"
              title="Selecione a moeda"
            >
              <option value="BRL">R$ BRL</option>
              <option value="USD">$ USD</option>
              <option value="EUR">€ EUR</option>
              <option value="GBP">£ GBP</option>
            </select>
            <DollarSign className="w-3 h-3 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Language Switcher */}
          <button
            onClick={() => setLang(lang === 'pt' ? 'en' : 'pt')}
            className="flex items-center gap-1 bg-[#12141c] hover:bg-white/10 text-slate-300 border border-white/10 text-xs px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
            title={lang === 'pt' ? 'Mudar para Inglês' : 'Switch to Portuguese'}
          >
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-semibold">{lang.toUpperCase()}</span>
          </button>

          {/* Dark / Light Toggle */}
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-1.5 rounded-lg bg-[#12141c] hover:bg-white/10 text-slate-300 border border-white/10 transition-colors cursor-pointer"
            title={darkMode ? 'Modo Claro' : 'Modo Escuro'}
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-400" />}
          </button>

          {/* Primary Action Button */}
          <button
            onClick={onOpenNewTransaction}
            className="flex items-center gap-1.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs sm:text-sm font-semibold px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg shadow-sm shadow-cyan-500/20 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.newEntry}</span>
          </button>
        </div>
      </div>

      {/* Mobile Navigation bar */}
      <div className="lg:hidden border-t border-white/5 px-4 py-2 flex justify-around bg-[#0c0e14]">
        <button
          onClick={() => setCurrentTab('dashboard')}
          className={`text-xs py-1 px-2 rounded font-medium ${
            currentTab === 'dashboard' ? 'text-cyan-400 font-bold' : 'text-slate-400'
          }`}
        >
          {t.navDashboard}
        </button>
        <button
          onClick={() => setCurrentTab('transactions')}
          className={`text-xs py-1 px-2 rounded font-medium ${
            currentTab === 'transactions' ? 'text-cyan-400 font-bold' : 'text-slate-400'
          }`}
        >
          {t.navTransactions}
        </button>
        <button
          onClick={() => setCurrentTab('budgets')}
          className={`text-xs py-1 px-2 rounded font-medium ${
            currentTab === 'budgets' ? 'text-cyan-400 font-bold' : 'text-slate-400'
          }`}
        >
          {t.navBudgets}
        </button>
        <button
          onClick={() => setCurrentTab('insights')}
          className={`text-xs py-1 px-2 rounded font-medium ${
            currentTab === 'insights' ? 'text-cyan-400 font-bold' : 'text-slate-400'
          }`}
        >
          {t.navInsights}
        </button>
      </div>
    </header>
  );
};
