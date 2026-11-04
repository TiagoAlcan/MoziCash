import React, { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react';

import type {
  CurrencyCode,
  FinancialSummary,
  LanguageCode,
  Meta,
  RecurringInput,
  RecurringItem,
  RecurringType,
  SaveResult,
  Transaction,
  TransactionInput,
  UserSettings,
} from './types/financial.ts';
import { EMPTY_SUMMARY } from './types/financial.ts';
import { supabase } from './lib/supabase.ts';
import { api } from './services/api.ts';
import { formatCurrency, translations } from './services/i18n.ts';
import { currentMonth, formatMonthLabel, shiftMonth } from './utils/dates.ts';

import { AuthScreen } from './components/AuthScreen.tsx';
import { Header, type Tab } from './components/Header.tsx';
import { NudgeBanner } from './components/NudgeBanner.tsx';
import { OnboardingCard } from './components/OnboardingCard.tsx';
import { RecurringSuggestions } from './components/RecurringSuggestions.tsx';
import { RecurringManager } from './components/RecurringManager.tsx';
import { DashboardOverview } from './components/DashboardOverview.tsx';
import { AnalyticsCharts } from './components/AnalyticsCharts.tsx';
import { TipsAndObservations } from './components/TipsAndObservations.tsx';
import { TransactionList } from './components/TransactionList.tsx';
import { BudgetAlerts } from './components/BudgetAlerts.tsx';
import { AiInsightsModal } from './components/AiInsightsModal.tsx';
import { TransactionFormModal } from './components/TransactionFormModal.tsx';

type Notice = { kind: 'error' | 'success' | 'warning'; text: string };

const THEME_KEY = 'mozicash_theme';

const initialDarkMode = (): boolean => {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) return saved !== 'light';
  } catch {
    /* armazenamento indisponível */
  }
  return typeof window === 'undefined' || !window.matchMedia?.('(prefers-color-scheme: light)').matches;
};

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [currency, setCurrency] = useState<CurrencyCode>('BRL');
  const [lang, setLang] = useState<LanguageCode>('pt');
  const [darkMode, setDarkMode] = useState<boolean>(initialDarkMode);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const [currentTab, setCurrentTab] = useState<Tab>('dashboard');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth());

  const [meta, setMeta] = useState<Meta | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const [summary, setSummary] = useState<FinancialSummary>(EMPTY_SUMMARY);
  const [recurring, setRecurring] = useState<RecurringItem[]>([]);
  const [pending, setPending] = useState<RecurringItem[]>([]);
  const [dataVersion, setDataVersion] = useState(0);
  const [loading, setLoading] = useState(false);

  const [notice, setNotice] = useState<Notice | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'voice' | 'chat' | 'manual'>('manual');
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [recurringAutoOpen, setRecurringAutoOpen] = useState<RecurringType | null>(null);

  const isPt = lang === 'pt';
  const t = translations[lang];

  // ---------------------------------------------------------------- Sessão
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => setSession(newSession));
    return () => data.subscription.unsubscribe();
  }, []);

  // ---------------------------------------------------------------- Tema
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      /* armazenamento indisponível */
    }
  }, [darkMode]);

  // ---------------------------------------------------------------- Avisos
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.kind === 'error' ? 8000 : 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const showError = (err: unknown) =>
    setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });

  // ---------------------------------------------------------------- Carga inicial (após login)
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    setSettingsLoaded(false);
    (async () => {
      try {
        const [metaData, settings, recurringItems] = await Promise.all([
          api.meta(),
          api.getSettings(),
          api.listRecurring(),
        ]);
        if (cancelled) return;
        setMeta(metaData);
        setCurrency(settings.currency);
        setLang(settings.lang);
        setDarkMode(settings.theme !== 'light');
        setRecurring(recurringItems);
        setSettingsLoaded(true);
      } catch (err) {
        if (!cancelled) showError(err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session?.user.id]);

  // Persiste preferências quando mudam (depois de carregadas do servidor)
  useEffect(() => {
    if (!session || !settingsLoaded) return;
    const settings: UserSettings = { currency, lang, theme: darkMode ? 'dark' : 'light' };
    api.saveSettings(settings).catch(showError);
  }, [currency, lang, darkMode, settingsLoaded]);

  // ---------------------------------------------------------------- Dados do mês
  const refreshMonth = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const [txs, sum, budgetMap, pendingItems] = await Promise.all([
        api.listTransactions(selectedMonth),
        api.summary(selectedMonth),
        api.listBudgets(),
        api.pendingRecurring(selectedMonth),
      ]);
      setTransactions(txs);
      setSummary(sum);
      setBudgets(budgetMap);
      setPending(pendingItems);
      setDataVersion((v) => v + 1);
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  }, [session?.user.id, selectedMonth]);

  useEffect(() => {
    refreshMonth();
  }, [refreshMonth]);

  const refreshRecurring = async () => setRecurring(await api.listRecurring());

  // ---------------------------------------------------------------- Ações
  const budgetNotice = (result: SaveResult) => {
    const alert = result.budget_alert;
    if (!alert || !meta) return null;
    const name = alert.category === meta.total_budget_key ? (isPt ? 'Teto global' : 'Global cap') : alert.category;
    const M = (v: number) => formatCurrency(v, currency, lang);
    return alert.status === 'exceeded'
      ? {
          kind: 'error' as const,
          text: isPt
            ? `Limite estourado em ${name}: ${M(alert.spent)} de ${M(alert.limit)} (+${M(alert.excess)}).`
            : `${name} limit exceeded: ${M(alert.spent)} of ${M(alert.limit)} (+${M(alert.excess)}).`,
        }
      : {
          kind: 'warning' as const,
          text: isPt
            ? `Atenção: ${name} já usou ${alert.percentage.toFixed(0)}% do limite (${M(alert.spent)} de ${M(alert.limit)}).`
            : `Heads up: ${name} is at ${alert.percentage.toFixed(0)}% of its limit.`,
        };
  };

  const handleSaveTransaction = async (tx: TransactionInput, id?: string) => {
    const result = id ? await api.updateTransaction(id, tx) : await api.createTransaction(tx);
    if (result.recurring) await refreshRecurring();
    const month = tx.date.slice(0, 7);
    if (month !== selectedMonth) setSelectedMonth(month);
    else await refreshMonth();
    setNotice(budgetNotice(result) ?? { kind: 'success', text: isPt ? 'Lançamento salvo.' : 'Entry saved.' });
  };

  const handleDeleteTransaction = async (id: string) => {
    try {
      await api.deleteTransaction(id);
      await refreshMonth();
    } catch (err) {
      showError(err);
    }
  };

  const handleTogglePaid = async (tx: Transaction) => {
    try {
      await api.setPaid(tx.id, !tx.paid);
      await refreshMonth();
    } catch (err) {
      showError(err);
    }
  };

  const handleSetBudget = async (category: string, limit: number) => {
    await api.setBudget(category, limit);
    await refreshMonth();
    setNotice({ kind: 'success', text: isPt ? 'Limite salvo.' : 'Limit saved.' });
  };

  const handleDeleteBudget = async (category: string) => {
    try {
      await api.deleteBudget(category);
      await refreshMonth();
    } catch (err) {
      showError(err);
    }
  };

  const handleConfirmRecurring = async (items: { id: string; amount?: number }[]) => {
    try {
      const result = await api.confirmRecurring(selectedMonth, items);
      await refreshMonth();
      setNotice({
        kind: 'success',
        text: isPt
          ? `${result.created.length} lançamento(s) recorrente(s) adicionado(s).`
          : `${result.created.length} recurring entr${result.created.length === 1 ? 'y' : 'ies'} added.`,
      });
    } catch (err) {
      showError(err);
    }
  };

  const handleCreateRecurring = async (item: RecurringInput) => {
    await api.createRecurring(item);
    await Promise.all([refreshRecurring(), refreshMonth()]);
    setNotice({
      kind: 'success',
      text: isPt
        ? 'Recorrente cadastrado. Ele aparecerá como sugestão em cada mês para você confirmar.'
        : 'Recurring item saved. It will be suggested every month.',
    });
  };

  const handleUpdateRecurring = async (id: string, item: RecurringInput) => {
    try {
      await api.updateRecurring(id, item);
      await Promise.all([refreshRecurring(), refreshMonth()]);
    } catch (err) {
      showError(err);
      throw err;
    }
  };

  const handleDeleteRecurring = async (id: string) => {
    try {
      await api.deleteRecurring(id);
      await Promise.all([refreshRecurring(), refreshMonth()]);
    } catch (err) {
      showError(err);
    }
  };

  const openRecurring = (type: RecurringType | null = null) => {
    setRecurringAutoOpen(type);
    setCurrentTab('recurring');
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

  const handleExport = async (kind: 'csv' | 'pdf') => {
    try {
      if (kind === 'csv') await api.exportCSV(selectedMonth, lang);
      else await api.exportPDF(selectedMonth, lang, currency);
    } catch (err) {
      showError(err);
    }
  };

  // ---------------------------------------------------------------- Render
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#090a0f]">
        <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
      </div>
    );
  }

  if (!session) return <AuthScreen />;

  if (!meta) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#090a0f] text-slate-300 text-sm px-4 text-center">
        {notice?.kind === 'error' ? (
          <>
            <p className="text-rose-300 max-w-md">{notice.text}</p>
            <button onClick={() => window.location.reload()} className="text-cyan-400 underline cursor-pointer">
              {isPt ? 'Tentar novamente' : 'Try again'}
            </button>
          </>
        ) : (
          <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
        )}
      </div>
    );
  }

  const monthNav = (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <button
          onClick={() => setSelectedMonth(shiftMonth(selectedMonth, -1))}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
          aria-label={isPt ? 'Mês anterior' : 'Previous month'}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <h1 className="text-base font-bold text-white min-w-[150px] text-center">{formatMonthLabel(selectedMonth, lang)}</h1>
        <button
          onClick={() => setSelectedMonth(shiftMonth(selectedMonth, 1))}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
          aria-label={isPt ? 'Próximo mês' : 'Next month'}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        {loading && <Loader2 className="w-4 h-4 text-cyan-400 animate-spin ml-1" />}
      </div>
      {selectedMonth !== currentMonth() && (
        <button onClick={() => setSelectedMonth(currentMonth())} className="text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer">
          {isPt ? 'Voltar ao mês atual' : 'Back to current month'}
        </button>
      )}
    </div>
  );

  const noticeStyle = {
    error: 'bg-rose-950/90 border-rose-500/40 text-rose-100',
    warning: 'bg-amber-950/90 border-amber-500/40 text-amber-100',
    success: 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100',
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#090a0f] text-white">
      <Header
        currentTab={currentTab}
        setCurrentTab={(tab) => {
          if (tab === 'recurring') setRecurringAutoOpen(null);
          setCurrentTab(tab);
        }}
        currency={currency}
        setCurrency={setCurrency}
        lang={lang}
        setLang={setLang}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        onOpenNewTransaction={() => handleOpenNew('manual')}
        userEmail={session.user.email ?? null}
        onSignOut={() => supabase.auth.signOut()}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {currentTab !== 'recurring' && monthNav}

        {currentTab === 'dashboard' && (
          <div className="space-y-6">
            {recurring.length === 0 && summary.total_income === 0 && <OnboardingCard lang={lang} onStart={openRecurring} />}

            <RecurringSuggestions
              pending={pending}
              month={selectedMonth}
              currency={currency}
              lang={lang}
              onConfirm={handleConfirmRecurring}
              onManage={() => openRecurring(null)}
            />

            <NudgeBanner onOpenVoice={() => handleOpenNew('voice')} onOpenChat={() => handleOpenNew('chat')} lang={lang} />

            <DashboardOverview summary={summary} currency={currency} lang={lang} />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                <AnalyticsCharts summary={summary} currency={currency} lang={lang} />
              </div>
              <div className="lg:col-span-1">
                <TipsAndObservations summary={summary} currency={currency} lang={lang} onOpenBudgets={() => setCurrentTab('budgets')} />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-white">
                  {isPt ? 'Últimos lançamentos do mês' : 'Latest entries this month'}
                </h2>
                <button
                  onClick={() => setCurrentTab('transactions')}
                  className="text-xs text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer"
                >
                  {isPt ? 'Ver extrato completo →' : 'View full ledger →'}
                </button>
              </div>
              <TransactionList
                transactions={transactions.slice(0, 6)}
                onEdit={handleEdit}
                onDelete={handleDeleteTransaction}
                onTogglePaid={handleTogglePaid}
                onExportCSV={() => handleExport('csv')}
                onExportPDF={() => handleExport('pdf')}
                currency={currency}
                lang={lang}
                selectedMonth={selectedMonth}
                setSelectedMonth={setSelectedMonth}
              />
            </div>
          </div>
        )}

        {currentTab === 'transactions' && (
          <TransactionList
            transactions={transactions}
            onEdit={handleEdit}
            onDelete={handleDeleteTransaction}
            onTogglePaid={handleTogglePaid}
            onExportCSV={() => handleExport('csv')}
            onExportPDF={() => handleExport('pdf')}
            currency={currency}
            lang={lang}
            selectedMonth={selectedMonth}
            setSelectedMonth={setSelectedMonth}
          />
        )}

        {currentTab === 'recurring' && (
          <RecurringManager
            key={recurringAutoOpen ?? 'none'}
            items={recurring}
            meta={meta}
            currency={currency}
            lang={lang}
            autoOpenType={recurringAutoOpen}
            onCreate={handleCreateRecurring}
            onUpdate={handleUpdateRecurring}
            onDelete={handleDeleteRecurring}
          />
        )}

        {currentTab === 'budgets' && (
          <BudgetAlerts
            summary={summary}
            budgets={budgets}
            meta={meta}
            currency={currency}
            lang={lang}
            onSetBudget={handleSetBudget}
            onDeleteBudget={handleDeleteBudget}
          />
        )}

        {currentTab === 'insights' && (
          <AiInsightsModal month={selectedMonth} dataVersion={dataVersion} currency={currency} lang={lang} />
        )}
      </main>

      <footer className="border-t border-white/5 py-6 px-4 mt-auto text-center text-xs text-slate-500">
        <span className="font-bold text-slate-300">MoziCash</span> · {t.tagline}
      </footer>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-md px-4 py-3 rounded-xl border shadow-2xl text-sm flex items-start gap-3 ${noticeStyle[notice.kind]}`}
        >
          <span className="flex-1">{notice.text}</span>
          <button onClick={() => setNotice(null)} aria-label={isPt ? 'Fechar aviso' : 'Dismiss'} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <TransactionFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingTransaction(null);
        }}
        onSave={handleSaveTransaction}
        initialTransaction={editingTransaction}
        initialMode={formMode}
        meta={meta}
        currency={currency}
        lang={lang}
      />
    </div>
  );
}
