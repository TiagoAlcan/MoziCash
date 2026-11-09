import React, { useState } from 'react';
import type { FinancialSummary, CurrencyCode, LanguageCode } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';

interface AnalyticsChartsProps {
  summary: FinancialSummary;
  currency: CurrencyCode;
  lang: LanguageCode;
}

// Tons médios que funcionam nos dois temas. Os 3 primeiros repetem as cores
// de tipo do app (azul, violeta, ocre) para as maiores categorias.
const CATEGORY_COLORS = [
  '#2e6da4',
  '#6d5bd0',
  '#c98a22',
  '#3f8f86',
  '#b4566f',
  '#7a8f3a',
  '#8a6a4f',
  '#5677c9',
  '#a0619e',
  '#6b7b72',
];

export const AnalyticsCharts: React.FC<AnalyticsChartsProps> = ({ summary, currency, lang }) => {
  const isPt = lang === 'pt';
  const M = (v: number) => formatCurrency(v, currency, lang);
  const [activeChart, setActiveChart] = useState<'timeline' | 'donut'>('timeline');
  const [hovered, setHovered] = useState<string | null>(null);

  // ------------------------------------------------------------ Rosca por categoria
  const categories = Object.entries(summary.category_breakdown).sort((a, b) => b[1] - a[1]);
  const totalExpense = summary.total_expenses || 1;
  let cumulative = 0;
  const segments = categories.map(([cat, amount], idx) => {
    const fraction = amount / totalExpense;
    const angle = Math.min(fraction * 360, 359.999);
    const start = cumulative;
    const end = cumulative + angle;
    cumulative += fraction * 360;
    const r = 64;
    const ir = 44;
    const c = 100;
    const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
    const pt = (radius: number, deg: number) => `${c + radius * Math.cos(rad(deg))} ${c + radius * Math.sin(rad(deg))}`;
    const large = angle > 180 ? 1 : 0;
    return {
      category: cat,
      amount,
      percentage: Math.round(fraction * 100),
      color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      path: `M ${pt(r, start)} A ${r} ${r} 0 ${large} 1 ${pt(r, end)} L ${pt(ir, end)} A ${ir} ${ir} 0 ${large} 0 ${pt(ir, start)} Z`,
    };
  });

  // ------------------------------------------------------------ Linha acumulada
  const days = Math.max(summary.days_in_month, 2);
  const points = Array.from({ length: days }, (_, i) => ({
    day: i + 1,
    income: summary.daily.income[i] ?? 0,
    expense: summary.daily.expense[i] ?? 0,
  }));
  const maxVal = Math.max(summary.total_income, summary.total_expenses, 100);
  const H = 180;
  const W = 520;
  const padX = 2;
  const padTop = 12;
  const padBottom = 4;
  const x = (day: number) => padX + ((day - 1) / (days - 1)) * (W - padX * 2);
  const yv = (v: number) => H - padBottom - (v / maxVal) * (H - padTop - padBottom);
  const line = (key: 'income' | 'expense') =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p.day)} ${yv(p[key])}`).join(' ');
  const expenseArea = `${line('expense')} L ${x(days)} ${yv(0)} L ${x(1)} ${yv(0)} Z`;
  const ticks = [1, Math.ceil(days / 2), days];

  const tabBtn = (id: 'timeline' | 'donut', label: string) => (
    <button
      role="tab"
      aria-selected={activeChart === id}
      onClick={() => setActiveChart(id)}
      className={`flex-1 sm:flex-initial px-3 py-1.5 text-sm font-medium rounded-md cursor-pointer ${
        activeChart === id ? 'bg-surface text-fg shadow-sm' : 'text-slate-400 hover:text-fg'
      }`}
    >
      {label}
    </button>
  );

  return (
    <section className="rounded-xl border border-ink/10 bg-surface p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-bold tracking-tight text-fg">{isPt ? 'Como o mês andou' : 'How the month went'}</h2>
        <div role="tablist" className="flex gap-1 p-1 bg-sunken rounded-lg self-stretch sm:self-auto">
          {tabBtn('timeline', isPt ? 'Dia a dia' : 'Day by day')}
          {tabBtn('donut', isPt ? 'Por categoria' : 'By category')}
        </div>
      </div>

      {activeChart === 'timeline' ? (
        <div>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-400 mb-2">
            <li className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-income-500" />
              {isPt ? 'Entradas acumuladas' : 'Income to date'}
            </li>
            <li className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-fg" />
              {isPt ? 'Gastos acumulados' : 'Spending to date'}
            </li>
          </ul>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto"
            role="img"
            aria-label={
              isPt
                ? `Total do mês: entradas ${M(summary.total_income)}, gastos ${M(summary.total_expenses)}`
                : `Month total: income ${M(summary.total_income)}, spending ${M(summary.total_expenses)}`
            }
          >
            {[0.5, 1].map((f) => (
              <line key={f} x1={padX} x2={W - padX} y1={yv(maxVal * f)} y2={yv(maxVal * f)} stroke="var(--mz-grid)" />
            ))}
            <line x1={padX} x2={W - padX} y1={yv(0)} y2={yv(0)} stroke="var(--mz-grid)" strokeWidth="1.5" />
            <path d={expenseArea} fill="var(--mz-fg)" opacity="0.06" />
            <path d={line('income')} fill="none" stroke="var(--color-income-500)" strokeWidth="2.5" strokeLinejoin="round" />
            <path d={line('expense')} fill="none" stroke="var(--mz-fg)" strokeWidth="2" strokeLinejoin="round" />
          </svg>
          <div className="flex justify-between text-xs text-slate-500 mt-1" aria-hidden="true">
            {ticks.map((d) => (
              <span key={d}>{isPt ? `dia ${d}` : `day ${d}`}</span>
            ))}
          </div>
        </div>
      ) : segments.length === 0 ? (
        <p className="text-sm text-slate-400 py-10 text-center">
          {isPt ? 'Sem gastos neste mês. Eles aparecem aqui agrupados por categoria.' : 'No spending this month yet.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          <div className="relative flex items-center justify-center">
            <svg viewBox="0 0 200 200" className="w-52 h-52" aria-hidden="true">
              {segments.map((seg) => (
                <path
                  key={seg.category}
                  d={seg.path}
                  fill={seg.color}
                  stroke="var(--mz-surface)"
                  strokeWidth="1.5"
                  opacity={hovered === null || hovered === seg.category ? 1 : 0.25}
                  className="transition-opacity cursor-pointer"
                  onMouseEnter={() => setHovered(seg.category)}
                  onMouseLeave={() => setHovered(null)}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-16">
              <span className="text-sm text-slate-400 truncate max-w-full">{hovered ?? (isPt ? 'Total gasto' : 'Total spent')}</span>
              <span className="text-lg font-bold text-fg">
                {M(hovered ? (summary.category_breakdown[hovered] ?? 0) : summary.total_expenses)}
              </span>
            </div>
          </div>

          <ul className="space-y-0.5 max-h-56 overflow-y-auto pr-1">
            {segments.map((seg) => (
              <li key={seg.category}>
                <button
                  type="button"
                  onMouseEnter={() => setHovered(seg.category)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(seg.category)}
                  onBlur={() => setHovered(null)}
                  className={`w-full flex items-center justify-between gap-3 text-sm px-2 py-1.5 rounded-md cursor-default ${
                    hovered === seg.category ? 'bg-ink/8' : ''
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                    <span className="text-slate-300 truncate">{seg.category}</span>
                  </span>
                  <span className="flex items-baseline gap-2 shrink-0">
                    <span className="text-slate-500 text-xs">{seg.percentage}%</span>
                    <span className="text-fg font-medium">{M(seg.amount)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
