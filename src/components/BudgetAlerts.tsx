import React, { useState } from 'react';
import { FinancialSummary, CurrencyCode, LanguageCode, TransactionCategory } from '../types/financial.ts';
import { translations, formatCurrency } from '../services/i18n.ts';
import { ShieldAlert, AlertTriangle, CheckCircle, Plus, Edit2, Sliders } from 'lucide-react';

interface BudgetAlertsProps {
  summary: FinancialSummary;
  budgets: Record<string, number>;
  onSetBudget: (category: string, limit_amount: number) => Promise<void>;
  currency: CurrencyCode;
  lang: LanguageCode;
}

export const BudgetAlerts: React.FC<BudgetAlertsProps> = ({
  summary,
  budgets,
  onSetBudget,
  currency,
  lang,
}) => {
  const t = translations[lang];
  const isPt = lang === 'pt';

  const [selectedCategory, setSelectedCategory] = useState<string>('Alimentação');
  const [limitInput, setLimitInput] = useState<number | ''>('');
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const categoriesList: TransactionCategory[] = [
    'Alimentação',
    'Transporte',
    'Lazer',
    'Saúde',
    'Educação',
    'Moradia',
    'Contas',
    'Assinaturas',
    'Compras',
    'Outros',
  ];

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory || !limitInput || Number(limitInput) <= 0) return;
    setIsSaving(true);
    try {
      await onSetBudget(selectedCategory, Number(limitInput));
      setIsEditing(false);
      setLimitInput('');
    } finally {
      setIsSaving(false);
    }
  };

  // Check exceeded categories
  const exceededBudgets = summary.budget_alerts.filter((b) => b.exceeded);
  const warningBudgets = summary.budget_alerts.filter((b) => !b.exceeded && b.percentage >= 75);

  return (
    <div className="space-y-4">
      {/* Exceeded Banner Alerts */}
      {exceededBudgets.length > 0 && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 sm:p-5 flex items-start gap-3.5 shadow-lg shadow-rose-950/20">
          <div className="p-2 rounded-lg bg-rose-500/20 text-rose-400 shrink-0 mt-0.5">
            <ShieldAlert className="w-5 h-5 animate-bounce" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-rose-300">
              {isPt ? 'Alerta Crítico: Limites Ultrapassados' : 'Critical Alert: Budgets Exceeded'}
            </h4>
            <p className="text-xs text-rose-200/90 mt-1 leading-relaxed">
              {isPt
                ? `Você excedeu o teto estipulado em ${exceededBudgets.map((b) => `"${b.category}" (+${formatCurrency(b.spent - b.limit, currency, lang)})`).join(', ')}. Reduza despesas não essenciais.`
                : `You exceeded the limit in ${exceededBudgets.map((b) => `"${b.category}" (+${formatCurrency(b.spent - b.limit, currency, lang)})`).join(', ')}. Cut back on non-essential spending.`}
            </p>
          </div>
        </div>
      )}

      {/* Main Budget Card */}
      <div className="rounded-xl border border-white/10 bg-[#12141c] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyan-400" />
              <span>{t.budgetLimitsTitle}</span>
            </h3>
            <span className="text-xs text-slate-400">
              {t.budgetLimitsSubtitle}
            </span>
          </div>

          <button
            onClick={() => setIsEditing(!isEditing)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isEditing ? (isPt ? 'Fechar Formulário' : 'Close Form') : t.setLimit}</span>
          </button>
        </div>

        {/* Set / Edit Budget Form */}
        {isEditing && (
          <form
            onSubmit={handleSaveBudget}
            className="mb-6 p-4 rounded-xl bg-white/[0.02] border border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t.category}
              </label>
              <select
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  const currentLim = budgets[e.target.value];
                  if (currentLim) setLimitInput(currentLim);
                }}
                className="w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 cursor-pointer"
              >
                {categoriesList.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {isPt ? 'Teto Mensal Máximo' : 'Max Monthly Limit'} ({currency})
              </label>
              <input
                type="number"
                step="10"
                min="10"
                required
                value={limitInput}
                onChange={(e) => setLimitInput(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder="Ex: 800.00"
                className="w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <button
                type="submit"
                disabled={isSaving}
                className="w-full py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                {isSaving ? (isPt ? 'Salvando...' : 'Saving...') : (isPt ? 'Gravar Teto' : 'Save Limit')}
              </button>
            </div>
          </form>
        )}

        {/* Budget Limit Progress Bars */}
        <div className="space-y-4">
          {summary.budget_alerts.length === 0 ? (
            <p className="text-xs text-slate-500 italic text-center py-6">
              {isPt
                ? 'Nenhum teto orçamentário configurado para as categorias com gastos.'
                : 'No budget limits configured for categories with spending.'}
            </p>
          ) : (
            summary.budget_alerts.map((alert) => {
              const pct = alert.percentage;
              let barColor = 'bg-emerald-500';
              let statusText = t.limitSafe;
              let badgeBg = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';

              if (pct >= 100) {
                barColor = 'bg-rose-500';
                statusText = t.limitExceeded;
                badgeBg = 'bg-rose-500/10 text-rose-400 border-rose-500/20';
              } else if (pct >= 75) {
                barColor = 'bg-amber-500';
                statusText = t.limitWarning;
                badgeBg = 'bg-amber-500/10 text-amber-400 border-amber-500/20';
              }

              return (
                <div key={alert.category} className="p-3.5 rounded-lg bg-white/[0.02] border border-white/5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{alert.category}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${badgeBg}`}>
                        {statusText} ({pct}%)
                      </span>
                    </div>
                    <div className="font-mono text-slate-300 text-right">
                      <strong className="text-white">{formatCurrency(alert.spent, currency, lang)}</strong>
                      <span className="text-slate-500 mx-1">/</span>
                      <span className="text-slate-400">{formatCurrency(alert.limit, currency, lang)}</span>
                    </div>
                  </div>

                  {/* Progress Bar Track */}
                  <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, pct)}%` }}
                      className={`h-full ${barColor} transition-all duration-300`}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      {alert.exceeded
                        ? isPt
                          ? `Excedido em ${formatCurrency(alert.spent - alert.limit, currency, lang)}`
                          : `Exceeded by ${formatCurrency(alert.spent - alert.limit, currency, lang)}`
                        : isPt
                        ? `Restante seguro: ${formatCurrency(alert.remaining, currency, lang)}`
                        : `Remaining safe: ${formatCurrency(alert.remaining, currency, lang)}`}
                    </span>
                    <button
                      onClick={() => {
                        setSelectedCategory(alert.category);
                        setLimitInput(alert.limit);
                        setIsEditing(true);
                      }}
                      className="text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer"
                    >
                      {isPt ? 'Ajustar' : 'Adjust'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
