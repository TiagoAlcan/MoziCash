import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert, Target, Trash2 } from 'lucide-react';
import type { BudgetAlert, CurrencyCode, FinancialSummary, LanguageCode, Meta } from '../types/financial.ts';
import { formatCurrency, translations } from '../services/i18n.ts';

interface Props {
  summary: FinancialSummary;
  budgets: Record<string, number>;
  meta: Meta;
  currency: CurrencyCode;
  lang: LanguageCode;
  onSetBudget: (category: string, limit: number) => Promise<void>;
  onDeleteBudget: (category: string) => Promise<void>;
}

const STATUS_STYLE = {
  ok: { bar: 'bg-income-500', text: 'text-income-400' },
  warning: { bar: 'bg-warn-400', text: 'text-warn-300' },
  exceeded: { bar: 'bg-danger-500', text: 'text-danger-400' },
};

export const BudgetAlerts: React.FC<Props> = ({ summary, budgets, meta, currency, lang, onSetBudget, onDeleteBudget }) => {
  const t = translations[lang];
  const isPt = lang === 'pt';
  const TOTAL = meta.total_budget_key;

  const [category, setCategory] = useState<string>(TOTAL);
  const [limit, setLimit] = useState<number | ''>(budgets[TOTAL] ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const label = (cat: string) => (cat === TOTAL ? (isPt ? 'Teto global de despesas' : 'Global spending cap') : cat);

  const selectCategory = (cat: string) => {
    setCategory(cat);
    setLimit(budgets[cat] ?? '');
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (limit === '' || !(Number(limit) > 0)) {
      setError(isPt ? 'Informe um limite maior que zero.' : 'Enter a limit above zero.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSetBudget(category, Math.round(Number(limit) * 100) / 100);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (cat: string) => {
    if (window.confirm(isPt ? `Remover o limite de "${label(cat)}"?` : `Remove the "${label(cat)}" limit?`)) {
      await onDeleteBudget(cat);
    }
  };

  const alerts: BudgetAlert[] = [...(summary.total_budget ? [summary.total_budget] : []), ...summary.budget_alerts];
  const exceeded = alerts.filter((a) => a.status === 'exceeded');
  const warnings = alerts.filter((a) => a.status === 'warning');

  return (
    <div className="space-y-5">
      {(exceeded.length > 0 || warnings.length > 0) && (
        <div className="space-y-2">
          {exceeded.length > 0 && (
            <div role="alert" className="p-3 rounded-xl bg-danger-500/10 border border-danger-500/30 text-danger-200 text-xs flex gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-danger-400" />
              <span>
                <strong>{t.limitExceeded}:</strong>{' '}
                {exceeded.map((a) => `${label(a.category)} (+${formatCurrency(a.excess, currency, lang)})`).join(', ')}
              </span>
            </div>
          )}
          {warnings.length > 0 && (
            <div className="p-3 rounded-xl bg-warn-500/10 border border-warn-500/30 text-warn-200 text-xs flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-warn-400" />
              <span>
                <strong>{t.limitWarning}:</strong>{' '}
                {warnings.map((a) => `${label(a.category)} (${a.percentage.toFixed(0)}%)`).join(', ')}
              </span>
            </div>
          )}
        </div>
      )}

      <form onSubmit={submit} className="rounded-xl border border-ink/10 bg-surface p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-fg flex items-center gap-2">
            <Target className="w-4 h-4 text-accent-400" />
            {t.budgetLimitsTitle}
          </h2>
          <p className="text-xs text-slate-400 mt-1">{t.budgetLimitsSubtitle}</p>
        </div>
        {error && <div className="p-2.5 rounded-lg bg-danger-500/15 border border-danger-500/30 text-danger-300 text-xs">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px_auto] gap-2 items-end">
          <label className="block text-xs text-slate-300">
            {t.category}
            <select
              value={category}
              onChange={(e) => selectCategory(e.target.value)}
              className="mt-1 w-full bg-app border border-ink/10 rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent-500"
            >
              <option value={TOTAL}>{label(TOTAL)}</option>
              <optgroup label={isPt ? 'Gastos fixos' : 'Fixed'}>
                {meta.categories.fixed.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </optgroup>
              <optgroup label={isPt ? 'Gastos variáveis' : 'Variable'}>
                {meta.categories.variable.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <label className="block text-xs text-slate-300">
            {isPt ? 'Limite mensal' : 'Monthly limit'} ({currency})
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={limit}
              onChange={(e) => setLimit(e.target.value === '' ? '' : Number(e.target.value))}
              className="mt-1 w-full bg-app border border-ink/10 rounded-lg px-3 py-2 text-xs text-fg focus:outline-none focus:border-accent-500"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="py-2 px-4 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {budgets[category] ? (isPt ? 'Atualizar' : 'Update') : t.setLimit}
          </button>
        </div>
        <p className="text-xs text-slate-500">
          {isPt
            ? 'Até 75% do limite está tranquilo, de 75% a 99% pede atenção e a partir de 100% está estourado. Você recebe um aviso ao salvar um gasto que muda a faixa.'
            : 'Under 75% of the limit is fine, 75–99% needs attention and 100% or more is over. You get a notice when a new expense changes the band.'}
        </p>
      </form>

      <div className="rounded-xl border border-ink/10 bg-surface p-4 sm:p-5">
        {alerts.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">
            {isPt ? 'Nenhum limite definido ainda.' : 'No limits set yet.'}
          </p>
        ) : (
          <ul className="space-y-4">
            {alerts.map((a) => {
              const style = STATUS_STYLE[a.status];
              return (
                <li key={a.category} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => selectCategory(a.category)}
                      className="font-semibold text-fg hover:text-accent-300 cursor-pointer text-left"
                    >
                      {label(a.category)}
                    </button>
                    <div className="flex items-center gap-2">
                      <span className={` ${style.text}`}>
                        {formatCurrency(a.spent, currency, lang)} / {formatCurrency(a.limit, currency, lang)}
                      </span>
                      <button
                        onClick={() => remove(a.category)}
                        className="p-1 rounded text-slate-500 hover:text-danger-400 cursor-pointer"
                        title={isPt ? 'Remover limite' : 'Remove limit'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div
                    className="h-2 rounded-full bg-ink/5 overflow-hidden"
                    role="progressbar"
                    aria-valuenow={Math.round(a.percentage)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={label(a.category)}
                  >
                    <div className={`h-full ${style.bar} transition-all`} style={{ width: `${Math.min(100, a.percentage)}%` }} />
                  </div>
                  <div className={`text-xs flex items-center gap-1 ${style.text}`}>
                    {a.status === 'ok' && <CheckCircle2 className="w-3 h-3" />}
                    {a.status !== 'ok' && <AlertTriangle className="w-3 h-3" />}
                    {a.percentage.toFixed(0)}%,{' '}
                    {a.status === 'exceeded'
                      ? `${isPt ? 'excedeu' : 'over by'} ${formatCurrency(a.excess, currency, lang)}`
                      : `${formatCurrency(a.remaining, currency, lang)} ${isPt ? 'disponíveis' : 'left'}`}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
