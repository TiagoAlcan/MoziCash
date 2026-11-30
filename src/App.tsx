import React, { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react';

import type {
  CurrencyCode,
  FinancialSummary,
  InsightsResponse,
  LanguageCode,
  Meta,
  RecurringInput,
  RecurringItem,
  ReceiptSaveResult,
  RecurringType,
  SaveResult,
  Transaction,
  TransactionInput,
  UserSettings,
} from './types/financial.ts';
import { EMPTY_SUMMARY } from './types/financial.ts';
import { supabase } from './lib/supabase.ts';
import { api } from './services/api.ts';
import { formatCurrency } from './services/i18n.ts';
import { currentMonth, formatMonthLabel, shiftMonth } from './utils/dates.ts';

import { AuthScreen, HAS_ACCOUNT_KEY } from './components/AuthScreen.tsx';
import { NewPasswordScreen } from './components/NewPasswordScreen.tsx';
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
import { ReceiptScanModal } from './components/ReceiptScanModal.tsx';
import { ReceiptDetailsModal } from './components/ReceiptDetailsModal.tsx';
import { MoziAssistant, type AssistantIntent } from './components/MoziAssistant.tsx';
import { SavingsSnapshot } from './components/SavingsSnapshot.tsx';

type Notice = { kind: 'error' | 'success' | 'warning'; text: string };

const THEME_KEY = 'mozicash_theme';
const ONBOARDING_DISMISSED_KEY = 'mozicash_onboarding_dismissed';

const readFlag = (key: string): boolean => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};

const writeFlag = (key: string) => {
  try {
    localStorage.setItem(key, '1');
  } catch {
    /* armazenamento indisponível */
  }
};

// O tema claro é o padrão; o escuro só vale se o usuário o escolheu (mesma regra do script em index.html).
const initialDarkMode = (): boolean => {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark';
  } catch {
    return false;
  }
};

const THEME_COLORS = { light: '#eef1ec', dark: '#0f1713' };

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => readFlag(ONBOARDING_DISMISSED_KEY));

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
  const [formDraft, setFormDraft] = useState<TransactionInput | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantIntent, setAssistantIntent] = useState<AssistantIntent>(null);
  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [recurringAutoOpen, setRecurringAutoOpen] = useState<RecurringType | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [openReceiptId, setOpenReceiptId] = useState<string | null>(null);

  const isPt = lang === 'pt';

  // ---------------------------------------------------------------- Sessão
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(newSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) writeFlag(HAS_ACCOUNT_KEY);
  }, [session?.user.id]);

  // ---------------------------------------------------------------- Tema
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', darkMode ? THEME_COLORS.dark : THEME_COLORS.light);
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
        setDarkMode(settings.theme === 'dark');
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

  // Análise de "onde economizar": carregada uma vez por mudança de dados e usada no resumo, na aba e pelo Mozi.
  const loadInsights = useCallback(async () => {
    if (!session) return;
    setInsightsLoading(true);
    setInsightsError(null);
    try {
      setInsights(await api.insights(selectedMonth, lang, currency));
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : String(err));
    } finally {
      setInsightsLoading(false);
    }
  }, [session?.user.id, selectedMonth, lang, currency]);

  useEffect(() => {
    setInsights(null);
  }, [selectedMonth]);

  useEffect(() => {
    if (dataVersion > 0 && settingsLoaded) loadInsights();
  }, [dataVersion, loadInsights, settingsLoaded]);

  const refreshRecurring = async () => setRecurring(await api.listRecurring());

  // ---------------------------------------------------------------- Ações
  const budgetNotice = (result: Pick<SaveResult, 'budget_alert'>) => {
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

  const handleReceiptSaved = async (result: ReceiptSaveResult) => {
    const month = result.receipt.purchase_date.slice(0, 7);
    if (month !== selectedMonth) setSelectedMonth(month);
    else await refreshMonth();
    const total = formatCurrency(result.receipt.total_amount, currency, lang);
    const count = result.transactions.length;
    setNotice(
      budgetNotice(result) ?? {
        kind: 'success',
        text: isPt
          ? `Nota salva: ${total} em ${count} ${count === 1 ? 'categoria' : 'categorias'}.`
          : `Receipt saved: ${total} across ${count} categor${count === 1 ? 'y' : 'ies'}.`,
      },
    );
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
    if (mode !== 'manual') {
      setAssistantIntent(null);
      // Muda a intenção depois de abrir, para o efeito disparar mesmo se o painel já estava aberto
      setTimeout(() => setAssistantIntent(mode), 0);
      setAssistantOpen(true);
      return;
    }
    setEditingTransaction(null);
    setFormDraft(null);
    setIsFormOpen(true);
  };

  const handleEdit = (tx: Transaction) => {
    setEditingTransaction(tx);
    setFormDraft(null);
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
      <div className="min-h-screen flex items-center justify-center bg-app">
        <Loader2 className="w-6 h-6 text-accent-400 animate-spin" />
      </div>
    );
  }

  if (recovering && session) {
    return (
      <NewPasswordScreen
        onDone={() => {
          setRecovering(false);
          setNotice({ kind: 'success', text: isPt ? 'Senha alterada.' : 'Password changed.' });
        }}
      />
    );
  }

  if (!session) return <AuthScreen />;

  if (!meta) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-app text-slate-300 text-sm px-4 text-center">
        {notice?.kind === 'error' ? (
          <>
            <p className="text-danger-300 max-w-md">{notice.text}</p>
            <button onClick={() => window.location.reload()} className="text-accent-400 underline cursor-pointer">
              {isPt ? 'Tentar novamente' : 'Try again'}
            </button>
          </>
        ) : (
          <Loader2 className="w-6 h-6 text-accent-400 animate-spin" />
        )}
      </div>
    );
  }

  const monthNav = (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <button
          onClick={() => setSelectedMonth(shiftMonth(selectedMonth, -1))}
          className="p-1.5 rounded-lg text-slate-400 hover:text-fg hover:bg-ink/5 cursor-pointer"
          aria-label={isPt ? 'Mês anterior' : 'Previous month'}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <h1 className="text-base font-semibold text-fg min-w-[150px] text-center">{formatMonthLabel(selectedMonth, lang)}</h1>
        <button
          onClick={() => setSelectedMonth(shiftMonth(selectedMonth, 1))}
          className="p-1.5 rounded-lg text-slate-400 hover:text-fg hover:bg-ink/5 cursor-pointer"
          aria-label={isPt ? 'Próximo mês' : 'Next month'}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        {loading && <Loader2 className="w-4 h-4 text-accent-400 animate-spin ml-1" />}
      </div>
      {selectedMonth !== currentMonth() && (
        <button onClick={() => setSelectedMonth(currentMonth())} className="text-sm text-accent-400 hover:underline cursor-pointer">
          {isPt ? 'Voltar ao mês atual' : 'Back to current month'}
        </button>
      )}
    </div>
  );

  const noticeStyle = {
    error: 'bg-danger-950/90 border-danger-500/40 text-danger-100',
    warning: 'bg-warn-950/90 border-warn-500/40 text-warn-100',
    success: 'bg-income-950/90 border-income-500/40 text-income-100',
  };

  return (
    <div className="min-h-screen flex flex-col bg-app text-fg">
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
        onOpenReceiptScan={() => setIsReceiptOpen(true)}
        userEmail={session.user.email ?? null}
        onSignOut={() => supabase.auth.signOut()}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {currentTab !== 'recurring' && monthNav}

        {currentTab === 'dashboard' && (
          <div className="space-y-8">
            {!onboardingDismissed && (
              <OnboardingCard
                lang={lang}
                hasIncome={recurring.some((r) => r.type === 'income') || summary.total_income > 0}
                hasFixed={recurring.some((r) => r.type === 'fixed') || summary.total_fixed > 0}
                hasExpense={summary.total_variable > 0}
                onStart={openRecurring}
                onLogExpense={() => handleOpenNew('chat')}
                onDismiss={() => {
                  writeFlag(ONBOARDING_DISMISSED_KEY);
                  setOnboardingDismissed(true);
                }}
              />
            )}

            <DashboardOverview summary={summary} month={selectedMonth} currency={currency} lang={lang} />

            <SavingsSnapshot
              insights={insights}
              loading={insightsLoading}
              summary={summary}
              currency={currency}
              lang={lang}
              onOpen={() => setCurrentTab('insights')}
            />

            <RecurringSuggestions
              pending={pending}
              month={selectedMonth}
              currency={currency}
              lang={lang}
              onConfirm={handleConfirmRecurring}
              onManage={() => openRecurring(null)}
            />

            <NudgeBanner
              onOpenVoice={() => handleOpenNew('voice')}
              onOpenChat={() => handleOpenNew('chat')}
              onOpenReceipt={() => setIsReceiptOpen(true)}
              lang={lang}
            />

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
                <h2 className="text-lg font-bold tracking-tight text-fg">
                  {isPt ? 'Últimos lançamentos' : 'Latest entries'}
                </h2>
                <button
                  onClick={() => setCurrentTab('transactions')}
                  className="text-sm text-accent-400 hover:underline font-medium cursor-pointer"
                >
                  {isPt ? 'Ver todos os lançamentos' : 'See all entries'}
                </button>
              </div>
              <TransactionList
                transactions={transactions.slice(0, 6)}
                onEdit={handleEdit}
                onDelete={handleDeleteTransaction}
                onTogglePaid={handleTogglePaid}
                onOpenReceipt={setOpenReceiptId}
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
            onOpenReceipt={setOpenReceiptId}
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
          <AiInsightsModal
            insights={insights}
            loading={insightsLoading}
            error={insightsError}
            onRefresh={loadInsights}
            summary={summary}
            currency={currency}
            lang={lang}
          />
        )}
      </main>

      <footer className="border-t border-ink/5 py-6 px-4 mt-auto text-center text-xs text-slate-500">
        MoziCash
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
          setFormDraft(null);
        }}
        onSave={handleSaveTransaction}
        initialTransaction={editingTransaction}
        initialDraft={formDraft}
        onOpenAssistant={() => handleOpenNew('chat')}
        meta={meta}
        currency={currency}
        lang={lang}
      />

      <ReceiptScanModal
        isOpen={isReceiptOpen}
        onClose={() => setIsReceiptOpen(false)}
        onSaved={handleReceiptSaved}
        meta={meta}
        currency={currency}
        lang={lang}
      />

      <MoziAssistant
        isOpen={assistantOpen}
        onOpenChange={(open) => {
          setAssistantOpen(open);
          if (!open) setAssistantIntent(null);
        }}
        intent={assistantIntent}
        meta={meta}
        summary={summary}
        insights={insights}
        currency={currency}
        lang={lang}
        onSave={(tx) => handleSaveTransaction(tx)}
        onEditDraft={(tx) => {
          setEditingTransaction(null);
          setFormDraft(tx);
          setIsFormOpen(true);
        }}
        onOpenReceipt={() => setIsReceiptOpen(true)}
        onOpenSavings={() => setCurrentTab('insights')}
      />

      <ReceiptDetailsModal
        receiptId={openReceiptId}
        onClose={() => setOpenReceiptId(null)}
        onDeleted={async () => {
          await refreshMonth();
          setNotice({ kind: 'success', text: isPt ? 'Nota e lançamentos excluídos.' : 'Receipt and entries deleted.' });
        }}
        meta={meta}
        currency={currency}
        lang={lang}
      />
    </div>
  );
}
