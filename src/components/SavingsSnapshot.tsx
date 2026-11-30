import React from 'react';
import { ArrowRight, Sprout } from 'lucide-react';
import type { CurrencyCode, FinancialSummary, InsightsResponse, LanguageCode } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';
import { impactLines, lifeImpact } from '../utils/savingsPlan.ts';

interface SavingsSnapshotProps {
  insights: InsightsResponse | null;
  loading: boolean;
  summary: FinancialSummary;
  currency: CurrencyCode;
  lang: LanguageCode;
  onOpen: () => void;
}

/** Síntese do "Onde economizar" na tela principal: quanto dá para guardar, o que isso muda e por onde começar. */
export const SavingsSnapshot: React.FC<SavingsSnapshotProps> = ({ insights, loading, summary, currency, lang, onOpen }) => {
  const isPt = lang === 'pt';
  const L = (pt: string, en: string) => (isPt ? pt : en);
  const M = (v: number) => formatCurrency(v, currency, lang);

  if (summary.transaction_count === 0) return null;

  if (!insights) {
    return (
      <div className="rounded-xl border border-ink/10 bg-surface p-5 animate-pulse" aria-busy={loading}>
        <div className="h-4 w-40 rounded bg-ink/10 mb-3" />
        <div className="h-6 w-72 max-w-full rounded bg-ink/10" />
      </div>
    );
  }

  const impact = lifeImpact(summary, insights);
  const lines = impactLines(impact, currency, lang).slice(1); // a 1ª linha já está no título
  const steps = impact.topActions.slice(0, 2);

  return (
    <section
      aria-labelledby="savings-snapshot-title"
      className="rounded-xl border border-accent-500/25 bg-gradient-to-br from-accent-950/70 to-surface p-5 grid grid-cols-1 lg:grid-cols-[1.1fr_1fr_auto] gap-5 lg:items-center"
    >
      <div>
        <span className="text-xs font-bold text-accent-400 flex items-center gap-1.5 mb-1">
          <Sprout className="w-4 h-4" />
          {L('Onde economizar · resumo', 'Where to save · summary')}
        </span>
        <h2 id="savings-snapshot-title" className="text-lg font-bold text-fg leading-snug">
          {impact.monthly > 0
            ? L(
                `Dá para guardar mais ${M(impact.monthly)} por mês — ${M(impact.yearly)} em um ano.`,
                `You could keep ${M(impact.monthly)} more a month — ${M(impact.yearly)} a year.`,
              )
            : L('Seu mês está equilibrado. Continue assim!', 'Your month is balanced. Keep it up!')}
        </h2>
        {lines.map((line) => (
          <p key={line} className="text-sm text-slate-300 mt-1">
            {line}
          </p>
        ))}
      </div>

      {steps.length > 0 && (
        <ol className="space-y-2">
          {steps.map((s, n) => (
            <li key={s.id} className="flex gap-2.5 text-sm">
              <span className="w-5 h-5 rounded-full bg-accent-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                {n + 1}
              </span>
              <span className="text-fg">
                {s.action}
                {s.potential_savings > 0 && (
                  <span className="text-income-300 font-semibold whitespace-nowrap"> +{M(s.potential_savings)}/{L('mês', 'mo')}</span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}

      <button
        onClick={onOpen}
        className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
      >
        {L('Ver meu plano', 'See my plan')}
        <ArrowRight className="w-4 h-4" />
      </button>
    </section>
  );
};
