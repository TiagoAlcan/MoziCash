import React from 'react';
import type { CurrencyCode, LanguageCode } from '../types/financial.ts';
import { translations } from '../services/i18n.ts';
import { Plus, Sun, Moon, Globe, LogOut, ScanLine } from 'lucide-react';
import { Wordmark } from './Wordmark.tsx';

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
  onOpenReceiptScan: () => void;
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
  onOpenReceiptScan,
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
    <header className="sticky top-0 z-40 border-b border-ink/10 bg-app/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <button
          onClick={() => setCurrentTab('dashboard')}
          className="flex items-center text-left cursor-pointer shrink-0 rounded-md"
          aria-label={isPt ? 'MoziCash, ir para a visão geral' : 'MoziCash, go to overview'}
        >
          <Wordmark />
        </button>

        <nav className="hidden lg:flex self-stretch items-stretch gap-1" aria-label={isPt ? 'Seções' : 'Sections'}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setCurrentTab(tab.id)}
              aria-current={currentTab === tab.id ? 'page' : undefined}
              className={`relative flex items-center px-3 text-sm font-medium transition-colors cursor-pointer ${
                currentTab === tab.id
                  ? 'text-fg after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-accent-500'
                  : 'text-slate-400 hover:text-fg'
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
              className="bg-surface text-xs text-slate-300 border border-ink/10 rounded-lg px-2 py-1.5 cursor-pointer hover:border-accent-500/50 focus:outline-none focus:border-accent-500"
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
            className="flex items-center gap-1 bg-surface hover:bg-ink/10 text-slate-300 border border-ink/10 text-xs px-2 py-1.5 rounded-lg cursor-pointer"
            title={isPt ? 'Mudar para inglês' : 'Switch to Portuguese'}
          >
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-semibold">{lang.toUpperCase()}</span>
          </button>

          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-1.5 rounded-lg bg-surface hover:bg-ink/10 text-slate-300 border border-ink/10 cursor-pointer"
            title={darkMode ? (isPt ? 'Modo claro' : 'Light mode') : isPt ? 'Modo escuro' : 'Dark mode'}
            aria-label={darkMode ? (isPt ? 'Ativar modo claro' : 'Switch to light mode') : isPt ? 'Ativar modo escuro' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            onClick={onSignOut}
            className="p-1.5 rounded-lg bg-surface hover:bg-ink/10 text-slate-300 border border-ink/10 cursor-pointer"
            title={`${isPt ? 'Sair' : 'Sign out'}${userEmail ? ` (${userEmail})` : ''}`}
            aria-label={isPt ? 'Sair' : 'Sign out'}
          >
            <LogOut className="w-4 h-4" />
          </button>

          <button
            onClick={onOpenReceiptScan}
            className="flex items-center gap-1.5 border border-accent-500/50 text-accent-300 hover:bg-accent-500/10 text-xs sm:text-sm font-semibold px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg cursor-pointer whitespace-nowrap"
            title={isPt ? 'Escanear nota fiscal (foto ou galeria)' : 'Scan a receipt (camera or gallery)'}
            aria-label={isPt ? 'Escanear nota fiscal' : 'Scan receipt'}
          >
            <ScanLine className="w-4 h-4" />
            <span className="hidden md:inline">{isPt ? 'Escanear nota' : 'Scan receipt'}</span>
          </button>

          <button
            onClick={onOpenNewTransaction}
            className="flex items-center gap-1.5 bg-accent-600 hover:bg-accent-700 text-white text-xs sm:text-sm font-semibold px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">{t.newEntry}</span>
          </button>
        </div>
      </div>

      <nav
        className="lg:hidden border-t border-ink/5 px-2 py-2 flex gap-1 overflow-x-auto bg-sunken"
        aria-label={isPt ? 'Seções' : 'Sections'}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setCurrentTab(tab.id)}
            aria-current={currentTab === tab.id ? 'page' : undefined}
            className={`text-sm py-1.5 px-3 rounded-md whitespace-nowrap cursor-pointer ${
              currentTab === tab.id ? 'text-fg font-semibold bg-ink/8' : 'text-slate-400 font-medium'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>
    </header>
  );
};
