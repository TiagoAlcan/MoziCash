import React from 'react';
import type { FinancialSummary, CurrencyCode, LanguageCode } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';
import { currentMonth } from '../utils/dates.ts';

interface DashboardOverviewProps {
  summary: FinancialSummary;
  month: string; // AAAA-MM selecionado
  currency: CurrencyCode;
  lang: LanguageCode;
}

/**
 * Topo do dashboard: responde "quanto ainda posso gastar?" em uma frase,
 * mostra o mês como uma única barra (fixos | variáveis | sobra) e deixa os
 * demais números numa linha secundária.
 */
export const DashboardOverview: React.FC<DashboardOverviewProps> = ({ summary, month, currency, lang }) => {
  const isPt = lang === 'pt';
  const locale = isPt ? 'pt-BR' : 'en-US';
  const M = (v: number) => formatCurrency(v, currency, lang);

  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(y, m, 0);
  const monthName = new Date(y, m - 1, 1).toLocaleDateString(locale, { month: 'long' });
  const lastDayLabel = lastDay.toLocaleDateString(locale, { day: 'numeric', month: 'long' });

  const now = currentMonth();
  const when: 'past' | 'current' | 'future' = month < now ? 'past' : month > now ? 'future' : 'current';

  const income = summary.total_income;
  const left = summary.net_balance;
  const hasIncome = income > 0;
  const over = left < 0;
  const daysLeft = Math.max(1, summary.days_in_month - summary.elapsed_days + 1);
  const perDay = left / daysLeft;

  // ------------------------------------------------------------ Frase principal
  let lead: string;
  let after: string | null = null;
  if (!hasIncome && summary.total_expenses === 0) {
    lead = isPt ? `Nada registrado em ${monthName} ainda.` : `Nothing logged in ${monthName} yet.`;
  } else if (!hasIncome) {
    lead = isPt ? 'Sem receita cadastrada. Você já gastou' : 'No income logged. You have spent';
    after = isPt ? 'Cadastre a receita do mês para saber quanto ainda pode gastar.' : 'Add this month’s income to see what you can still spend.';
  } else if (when === 'current') {
    lead = over
      ? isPt ? 'Você já passou da receita do mês em' : 'You are over this month’s income by'
      : isPt ? 'Você ainda pode gastar' : 'You can still spend';
    after = over
      ? isPt ? `Faltam ${daysLeft} dia${daysLeft > 1 ? 's' : ''} para o fim do mês.` : `${daysLeft} day${daysLeft > 1 ? 's' : ''} left this month.`
      : isPt
        ? `até ${lastDayLabel}. Dá cerca de ${M(perDay)} por dia.`
        : `until ${lastDayLabel}. That's about ${M(perDay)} a day.`;
  } else if (when === 'past') {
    lead = over
      ? isPt ? `Em ${monthName}, você passou da receita em` : `In ${monthName}, you went over income by`
      : isPt ? `Em ${monthName}, sobraram` : `In ${monthName}, you had left`;
  } else {
    lead = over
      ? isPt ? `Para ${monthName}, os lançamentos já passam da receita em` : `For ${monthName}, entries already exceed income by`
      : isPt ? `Para ${monthName}, estão livres até agora` : `For ${monthName}, still free so far`;
  }

  const big = !hasIncome && summary.total_expenses === 0 ? null : !hasIncome ? summary.total_expenses : Math.abs(left);

  // ------------------------------------------------------------ Barra do mês
  // Base = receita; se os gastos passarem dela, a base vira o total gasto e
  // o trecho além da receita aparece hachurado em vermelho.
  const base = Math.max(income, summary.total_expenses, 1);
  const pct = (v: number) => `${(Math.max(0, v) / base) * 100}%`;
  const incomeMark = hasIncome && over ? (income / base) * 100 : null;

  const stats: { label: string; value: string; note?: string; dot?: string }[] = [
    { label: isPt ? 'Receitas' : 'Income', value: M(income), dot: 'bg-income-500' },
    {
      label: isPt ? 'Gastos fixos' : 'Fixed',
      value: M(summary.total_fixed),
      note: summary.total_fixed_pending > 0 ? `${M(summary.total_fixed_pending)} ${isPt ? 'a pagar' : 'unpaid'}` : undefined,
      dot: 'bg-fixed-500',
    },
    {
      label: isPt ? 'Gastos variáveis' : 'Variable',
      value: M(summary.total_variable),
      note: summary.elapsed_days > 0 ? `${M(summary.daily_variable_average)} ${isPt ? 'por dia' : 'a day'}` : undefined,
      dot: 'bg-variable-500',
    },
    {
      label: isPt ? 'Poupança' : 'Savings rate',
      value: summary.savings_rate === null ? '—' : `${summary.savings_rate.toFixed(1).replace('.', isPt ? ',' : '.')}%`,
      note: summary.savings_rate === null ? undefined : summary.savings_rate >= 20 ? (isPt ? 'meta de 20% atingida' : '20% goal met') : isPt ? 'meta: 20%' : 'goal: 20%',
    },
  ];
  if (when === 'current' && hasIncome) {
    stats.push({
      label: isPt ? 'Previsão para o fim do mês' : 'Projected month end',
      value: M(summary.projected_balance),
      note: isPt ? 'no ritmo atual' : 'at the current pace',
    });
  }

  return (
    <section aria-labelledby="mz-hero" className="pt-2">
      <h2 id="mz-hero" className="text-lg sm:text-xl font-medium text-slate-300 leading-snug max-w-2xl">
        {lead}
      </h2>
      {big !== null && (
        <p
          className={`mt-1 text-[2.75rem] leading-[1.05] sm:text-6xl lg:text-7xl font-bold tracking-[-0.03em] break-words ${
            over || !hasIncome ? 'text-danger-400' : 'text-fg'
          }`}
        >
          {M(big)}
        </p>
      )}
      {after && <p className="mt-2 text-base text-slate-400 max-w-2xl">{after}</p>}

      {hasIncome || summary.total_expenses > 0 ? (
        <div className="mt-6">
          <div
            className="relative h-4 sm:h-5 w-full rounded-md bg-ink/7 overflow-hidden flex"
            role="img"
            aria-label={
              isPt
                ? `Fixos ${M(summary.total_fixed)}, variáveis ${M(summary.total_variable)}, ${over ? 'excedente' : 'sobra'} ${M(Math.abs(left))}`
                : `Fixed ${M(summary.total_fixed)}, variable ${M(summary.total_variable)}, ${over ? 'over by' : 'left'} ${M(Math.abs(left))}`
            }
          >
            <div className="bg-fixed-500 h-full" style={{ width: pct(summary.total_fixed) }} />
            <div className="bg-variable-500 h-full border-l-2 border-app" style={{ width: pct(summary.total_variable) }} />
            {!over && hasIncome && <div className="bg-income-500/25 h-full border-l-2 border-app" style={{ width: pct(left) }} />}
            {incomeMark !== null && (
              <div
                className="absolute inset-y-0 right-0"
                style={{
                  left: `${incomeMark}%`,
                  background:
                    'repeating-linear-gradient(135deg, var(--color-danger-500) 0 4px, transparent 4px 8px)',
                  opacity: 0.85,
                }}
              />
            )}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-400">
            <li className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-fixed-500" />
              {isPt ? 'Fixos' : 'Fixed'}
            </li>
            <li className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-variable-500" />
              {isPt ? 'Variáveis' : 'Variable'}
            </li>
            {hasIncome && (
              <li className="flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-sm ${over ? 'bg-danger-500' : 'bg-income-500/40'}`} />
                {over ? (isPt ? 'Além da receita' : 'Over income') : isPt ? 'Ainda livre' : 'Still free'}
              </li>
            )}
          </ul>
        </div>
      ) : null}

      <dl className="mt-8 grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-wrap gap-x-10 gap-y-5 border-t border-ink/10 pt-5">
        {stats.map((s) => (
          <div key={s.label} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-sm text-slate-400">
              {s.dot && <span className={`w-2 h-2 rounded-full ${s.dot}`} />}
              {s.label}
            </dt>
            <dd className="mt-0.5 text-xl font-semibold text-fg truncate">{s.value}</dd>
            {s.note && <dd className="text-sm text-slate-500 truncate">{s.note}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
};
