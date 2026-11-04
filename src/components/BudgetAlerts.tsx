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
  ok: { bar: 'bg-emerald-500', text: 'text-emerald-400' },
  warning: { bar: 'bg-amber-400', text: 'text-amber-300' },
  exceeded: { bar: 'bg-rose-500', text: 'text-rose-400' },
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
            <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
              <span>
                <strong>{t.limitExceeded}:</strong>{' '}
                {exceeded.map((a) => `${label(a.category)} (+${formatCurrency(a.excess, currency, lang)})`).join(', ')}
              </span>
            </div>
          )}
          {warnings.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                <strong>{t.limitWarning}:</strong>{' '}
                {warnings.map((a) => `${label(a.category)} (${a.percentage.toFixed(0)}%)`).join(', ')}
              </span>
            </div>
          )}
        </div>
      )}

      <form onSubmit={submit} className="rounded-xl border border-white/10 bg-[#12141c] p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Target className="w-4 h-4 text-cyan-400" />
            {t.budgetLimitsTitle}
          </h2>
          <p className="text-xs text-slate-400 mt-1">{t.budgetLimitsSubtitle}</p>
        </div>
        {error && <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px_auto] gap-2 items-end">
          <label className="block text-xs text-slate-300">
            {t.category}
            <select
              value={category}
              onChange={(e) => selectCategory(e.target.value)}
              className="mt-1 w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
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
              className="mt-1 w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="py-2 px-4 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {budgets[category] ? (isPt ? 'Atualizar' : 'Update') : t.setLimit}
          </button>
        </div>
        <p className="text-[11px] text-slate-500">
          {isPt
            ? 'Faixas: até 75% seguro · 75% a 99% atenção · 100% ou mais estourado. Você recebe um aviso ao salvar um gasto que cruza essas faixas.'
            : 'Bands: under 75% safe · 75–99% warning · 100%+ exceeded. You get a notice when saving an expense that crosses a band.'}
        </p>
      </form>

      <div className="rounded-xl border border-white/10 bg-[#12141c] p-4 sm:p-5">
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
                      className="font-semibold text-white hover:text-cyan-300 cursor-pointer text-left"
                    >
                      {label(a.category)}
                    </button>
                    <div className="flex items-center gap-2">
                      <span className={`font-mono tabular-nums ${style.text}`}>
                        {formatCurrency(a.spent, currency, lang)} / {formatCurrency(a.limit, currency, lang)}
                      </span>
                      <button
                        onClick={() => remove(a.category)}
                        className="p-1 rounded text-slate-500 hover:text-rose-400 cursor-pointer"
                        title={isPt ? 'Remover limite' : 'Remove limit'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div
                    className="h-2 rounded-full bg-white/5 overflow-hidden"
                    role="progressbar"
                    aria-valuenow={Math.round(a.percentage)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={label(a.category)}
                  >
                    <div className={`h-full ${style.bar} transition-all`} style={{ width: `${Math.min(100, a.percentage)}%` }} />
                  </div>
                  <div className={`text-[11px] flex items-center gap-1 ${style.text}`}>
                    {a.status === 'ok' && <CheckCircle2 className="w-3 h-3" />}
                    {a.status !== 'ok' && <AlertTriangle className="w-3 h-3" />}
                    {a.percentage.toFixed(0)}% ·{' '}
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
