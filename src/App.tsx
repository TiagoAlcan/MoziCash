/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Transaction, CurrencyCode, LanguageCode, FinancialSummary } from './types/financial.ts';
import { StorageService } from './services/storageService.ts';
import { ExportService } from './services/exportService.ts';
import { translations } from './services/i18n.ts';

import { Header } from './components/Header.tsx';
import { NudgeBanner } from './components/NudgeBanner.tsx';
import { InitialIncomeSetup } from './components/InitialIncomeSetup.tsx';
import { DashboardOverview } from './components/DashboardOverview.tsx';
import { AnalyticsCharts } from './components/AnalyticsCharts.tsx';
import { TipsAndObservations } from './components/TipsAndObservations.tsx';
import { TransactionList } from './components/TransactionList.tsx';
import { BudgetAlerts } from './components/BudgetAlerts.tsx';
import { AiInsightsModal } from './components/AiInsightsModal.tsx';
import { TransactionFormModal } from './components/TransactionFormModal.tsx';

export default function App() {
  const [currency, setCurrency] = useState<CurrencyCode>('BRL');
  const [lang, setLang] = useState<LanguageCode>('pt');
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [currentTab, setCurrentTab] = useState<'dashboard' | 'transactions' | 'budgets' | 'insights'>('dashboard');

  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthStr);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const [summary, setSummary] = useState<FinancialSummary>({
    total_income: 0,
    total_fixed: 0,
    total_variable: 0,
    total_expenses: 0,
    net_balance: 0,
    savings_rate: 0,
    transaction_count: 0,
    category_breakdown: {},
    budget_alerts: [],
  });

  const [isBackendOnline, setIsBackendOnline] = useState<boolean>(true);
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [isRecurringIncomeModalOpen, setIsRecurringIncomeModalOpen] = useState<boolean>(false);
  const [formMode, setFormMode] = useState<'voice' | 'chat' | 'manual'>('manual');
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

  // Sync Dark Mode class with <html>
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      document.body.className = "bg-[#090a0f] text-slate-100 font-['Plus_Jakarta_Sans',sans-serif] antialiased selection:bg-cyan-500/20 selection:text-cyan-300 min-h-screen";
    } else {
      document.documentElement.classList.remove('dark');
      document.body.className = "bg-slate-50 text-slate-900 font-['Plus_Jakarta_Sans',sans-serif] antialiased selection:bg-cyan-500/20 selection:text-cyan-800 min-h-screen";
    }
  }, [darkMode]);

  // Load Initial Data
  const refreshData = async () => {
    const isOnline = await StorageService.checkBackend();
    setIsBackendOnline(isOnline);

    const [txList, budgetMap, sum] = await Promise.all([
      StorageService.getTransactions(),
      StorageService.getBudgets(),
      StorageService.getSummary(selectedMonth),
    ]);

    setTransactions(txList);
    setBudgets(budgetMap);
    setSummary(sum);
  };

  useEffect(() => {
    refreshData();
  }, [selectedMonth]);

  // Handlers
  const handleSaveTransaction = async (tx: Omit<Transaction, 'id'> & { id?: string }) => {
    await StorageService.saveTransaction(tx);
    await refreshData();
  };

  const handleSaveRecurringIncome = async (
    amount: number,
    title: string,
    date: string,
    description?: string
  ) => {
    const existingRecurring = transactions.find(
      (t) => t.type === 'income' && t.date.startsWith(selectedMonth)
    );

    await StorageService.saveTransaction({
      id: existingRecurring ? existingRecurring.id : `tx_recurring_${selectedMonth}_${Date.now()}`,
      title: title || (lang === 'pt' ? 'Salário Mensal / Renda Recorrente' : 'Monthly Recurring Income'),
      date: date || `${selectedMonth}-05`,
      description: description || (lang === 'pt' ? 'Receita recorrente base para o mês todo' : 'Baseline recurring income'),
      amount: amount,
      category: 'Salário',
      type: 'income',
    });
    setIsRecurringIncomeModalOpen(false);
    await refreshData();
  };

  const handleDeleteTransaction = async (id: string) => {
    await StorageService.deleteTransaction(id);
    await refreshData();
  };

  const handleSetBudget = async (category: string, limit_amount: number) => {
    await StorageService.setBudget(category, limit_amount);
    await refreshData();
  };

  const handleOpenNew = (mode: 'voice' | 'chat' | 'manual' = 'manual') => {
    setEditingTransaction(null);
    setFormMode(mode);
    setIsFormOpen(true);
  };

  const handleEdit = (tx: Transaction) => {
    setEditingTransaction(tx);
    setFormMode('manual');
    setIsFormOpen(true);
  };

  const handleExportCSV = () => {
    ExportService.exportToCSV(transactions, `mozicash_relatorio_${selectedMonth}.csv`, currency, lang);
  };

  const handleExportPDF = () => {
    ExportService.printPDFReport(summary, transactions, selectedMonth, currency, lang);
  };

  const t = translations[lang];

  return (
    <div className={`min-h-screen flex flex-col ${darkMode ? 'bg-[#090a0f] text-slate-100' : 'bg-slate-50 text-slate-900'}`}>
      {/* Top Header */}
      <Header
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        currency={currency}
        setCurrency={setCurrency}
        lang={lang}
        setLang={setLang}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        onOpenNewTransaction={() => handleOpenNew('manual')}
        isBackendOnline={isBackendOnline}
      />

      {/* Main Viewport Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Initial Setup Card for Recurring Income (If income is zero or user needs to set it initially) */}
        {summary.total_income === 0 && currentTab === 'dashboard' && (
          <InitialIncomeSetup
            currentIncome={summary.total_income}
            onSaveIncome={handleSaveRecurringIncome}
            currency={currency}
            lang={lang}
            selectedMonth={selectedMonth}
          />
        )}

        {/* Nudge Banner for quick voice/chat inputs */}
        <NudgeBanner
          onOpenVoice={() => handleOpenNew('voice')}
          onOpenChat={() => handleOpenNew('chat')}
          lang={lang}
        />

        {/* View 1: Dashboard Overview */}
        {currentTab === 'dashboard' && (
          <div className="space-y-6">
            <DashboardOverview
              summary={summary}
              currency={currency}
              lang={lang}
              onEditRecurringIncome={() => setIsRecurringIncomeModalOpen(true)}
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                <AnalyticsCharts
                  summary={summary}
                  transactions={transactions}
                  currency={currency}
                  lang={lang}
                />
              </div>
              <div className="lg:col-span-1">
                <TipsAndObservations
                  summary={summary}
                  currency={currency}
                  lang={lang}
                  onOpenBudgets={() => setCurrentTab('budgets')}
                />
              </div>
            </div>

            {/* Recent Transactions in Dashboard */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>{lang === 'pt' ? 'Últimos Lançamentos Registrados' : 'Recent Registered Entries'}</span>
                </h3>
                <button
                  onClick={() => setCurrentTab('transactions')}
                  className="text-xs text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer"
                >
                  {lang === 'pt' ? 'Ver Extrato Completo →' : 'View Full Ledger →'}
                </button>
              </div>
              <TransactionList
                transactions={transactions.slice(0, 6)}
                onEdit={handleEdit}
                onDelete={handleDeleteTransaction}
                onExportCSV={handleExportCSV}
                onExportPDF={handleExportPDF}
                currency={currency}
                lang={lang}
                selectedMonth={selectedMonth}
                setSelectedMonth={setSelectedMonth}
              />
            </div>
          </div>
        )}

        {/* View 2: Full Transactions Ledger */}
        {currentTab === 'transactions' && (
          <TransactionList
            transactions={transactions}
            onEdit={handleEdit}
            onDelete={handleDeleteTransaction}
            onExportCSV={handleExportCSV}
            onExportPDF={handleExportPDF}
            currency={currency}
            lang={lang}
            selectedMonth={selectedMonth}
            setSelectedMonth={setSelectedMonth}
          />
        )}

        {/* View 3: Budget Limits & Alerts */}
        {currentTab === 'budgets' && (
          <BudgetAlerts
            summary={summary}
            budgets={budgets}
            onSetBudget={handleSetBudget}
            currency={currency}
            lang={lang}
          />
        )}

        {/* View 4: AI Insights & Savings Strategy */}
        {currentTab === 'insights' && (
          <AiInsightsModal
            summary={summary}
            transactions={transactions}
            currency={currency}
            lang={lang}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 py-6 px-4 mt-auto text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-300">MoziCash</span>
            <span>·</span>
            <span>{t.tagline}</span>
            <span>·</span>
            <span>Python SQLite Backend</span>
          </div>
          <div>
            <span>© {new Date().getFullYear()} MoziCash · {lang === 'pt' ? 'Controle Financeiro de Alta Performance' : 'High Performance Financial Control'}</span>
          </div>
        </div>
      </footer>

      {/* Input Modal for Daily Transactions (Voice, Chat, Manual) */}
      <TransactionFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingTransaction(null);
        }}
        onSave={handleSaveTransaction}
        initialTransaction={editingTransaction}
        initialMode={formMode}
        currency={currency}
        lang={lang}
        onOpenRecurringIncomeSetup={() => setIsRecurringIncomeModalOpen(true)}
      />

      {/* Dedicated Modal for Setting / Updating Recurring Monthly Income */}
      {isRecurringIncomeModalOpen && (
        <InitialIncomeSetup
          currentIncome={summary.total_income}
          onSaveIncome={handleSaveRecurringIncome}
          currency={currency}
          lang={lang}
          selectedMonth={selectedMonth}
          isModal={true}
          onClose={() => setIsRecurringIncomeModalOpen(false)}
        />
      )}
    </div>
  );
}
