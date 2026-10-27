import React, { useState } from 'react';
import { FinancialSummary, Transaction, CurrencyCode, LanguageCode } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';
import { BarChart3, PieChart as PieIcon, LineChart } from 'lucide-react';

interface AnalyticsChartsProps {
  summary: FinancialSummary;
  transactions: Transaction[];
  currency: CurrencyCode;
  lang: LanguageCode;
}

export const AnalyticsCharts: React.FC<AnalyticsChartsProps> = ({
  summary,
  transactions,
  currency,
  lang,
}) => {
  const isPt = lang === 'pt';
  const [activeChart, setActiveChart] = useState<'timeline' | 'donut'>('timeline');
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);

  // --- Donut Chart Math ---
  const categories = Object.entries(summary.category_breakdown).sort((a, b) => b[1] - a[1]);
  const totalExpenseVal = summary.total_expenses || 1;

  const colorPalette = [
    '#38bdf8', // sky-400
    '#f97316', // orange-500
    '#a855f7', // purple-500
    '#10b981', // emerald-500
    '#f43f5e', // rose-500
    '#eab308', // yellow-500
    '#06b6d4', // cyan-500
    '#6366f1', // indigo-500
    '#ec4899', // pink-500
    '#64748b', // slate-500
  ];

  let cumulativeAngle = 0;
  const donutSegments = categories.map(([cat, amount], idx) => {
    const fraction = amount / totalExpenseVal;
    const angle = fraction * 360;
    const startAngle = cumulativeAngle;
    const endAngle = cumulativeAngle + angle;
    cumulativeAngle += angle;

    // SVG arc coordinates
    const radius = 64;
    const innerRadius = 42;
    const cx = 100;
    const cy = 100;

    const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
    const x1 = cx + radius * Math.cos(toRad(startAngle));
    const y1 = cy + radius * Math.sin(toRad(startAngle));
    const x2 = cx + radius * Math.cos(toRad(endAngle));
    const y2 = cy + radius * Math.sin(toRad(endAngle));
    const ix1 = cx + innerRadius * Math.cos(toRad(endAngle));
    const iy1 = cy + innerRadius * Math.sin(toRad(endAngle));
    const ix2 = cx + innerRadius * Math.cos(toRad(startAngle));
    const iy2 = cy + innerRadius * Math.sin(toRad(startAngle));

    const largeArc = angle > 180 ? 1 : 0;

    const pathData = `
      M ${x1} ${y1}
      A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}
      L ${ix1} ${iy1}
      A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${ix2} ${iy2}
      Z
    `;

    return {
      category: cat,
      amount,
      percentage: Math.round(fraction * 100),
      color: colorPalette[idx % colorPalette.length],
      pathData,
    };
  });

  // --- Timeline Chart Math (Day-by-Day cumulative) ---
  const daysInMonth = 31;
  const dailyIncome: number[] = new Array(daysInMonth).fill(0);
  const dailyExpense: number[] = new Array(daysInMonth).fill(0);

  transactions.forEach((t) => {
    const day = parseInt(t.date.split('-')[2] || '1', 10);
    const dayIdx = Math.min(Math.max(day - 1, 0), daysInMonth - 1);
    if (t.type === 'income') {
      dailyIncome[dayIdx] += t.amount;
    } else {
      dailyExpense[dayIdx] += t.amount;
    }
  });

  // Accumulate
  let accInc = 0;
  let accExp = 0;
  const cumulativePoints = Array.from({ length: daysInMonth }).map((_, i) => {
    accInc += dailyIncome[i];
    accExp += dailyExpense[i];
    return { day: i + 1, income: accInc, expense: accExp };
  });

  const maxVal = Math.max(summary.total_income, summary.total_expenses, 1000);
  const chartHeight = 160;
  const chartWidth = 500;

  const getX = (day: number) => ((day - 1) / (daysInMonth - 1)) * (chartWidth - 40) + 20;
  const getY = (val: number) => chartHeight - (val / maxVal) * (chartHeight - 30) - 15;

  const incomeLinePath = cumulativePoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(p.day)} ${getY(p.income)}`)
    .join(' ');

  const expenseLinePath = cumulativePoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(p.day)} ${getY(p.expense)}`)
    .join(' ');

  const expenseAreaPath = `${expenseLinePath} L ${getX(daysInMonth)} ${chartHeight - 15} L 20 ${chartHeight - 15} Z`;

  return (
    <div className="rounded-xl border border-white/10 bg-[#12141c] p-4 sm:p-5">
      {/* Header with Switcher */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-bold tracking-tight text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-cyan-400" />
            <span>{isPt ? 'Análise Visual de Saldos & Despesas' : 'Balance & Expense Visual Analytics'}</span>
          </h3>
          <span className="text-xs text-slate-400">
            {isPt ? 'Comportamento financeiro do mês' : 'Monthly financial patterns'}
          </span>
        </div>

        {/* Chart View Toggle */}
        <div className="flex items-center gap-1 p-1 bg-white/5 rounded-lg border border-white/5 self-stretch sm:self-auto justify-center">
          <button
            onClick={() => setActiveChart('timeline')}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              activeChart === 'timeline'
                ? 'bg-cyan-500 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <LineChart className="w-3.5 h-3.5" />
            <span>{isPt ? 'Evolução no Mês' : 'Monthly Flow'}</span>
          </button>
          <button
            onClick={() => setActiveChart('donut')}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              activeChart === 'donut'
                ? 'bg-cyan-500 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <PieIcon className="w-3.5 h-3.5" />
            <span>{isPt ? 'Categorias' : 'Categories'}</span>
          </button>
        </div>
      </div>

      {/* Main Chart Area */}
      {activeChart === 'timeline' ? (
        <div>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2 px-1">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span>{isPt ? 'Receitas Acumuladas' : 'Cumulative Income'}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                <span>{isPt ? 'Despesas Acumuladas' : 'Cumulative Expenses'}</span>
              </span>
            </div>
            <span className="font-mono text-slate-500">
              {isPt ? 'Dias 1 a 31' : 'Days 1 to 31'}
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-44">
              <defs>
                <linearGradient id="expenseAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Grid Horizontal Guidelines */}
              {[0.25, 0.5, 0.75, 1].map((pct) => {
                const y = chartHeight - pct * (chartHeight - 30) - 15;
                return (
                  <g key={pct}>
                    <line
                      x1="20"
                      y1={y}
                      x2={chartWidth - 20}
                      y2={y}
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="4 4"
                    />
                  </g>
                );
              })}

              {/* Area Under Expenses */}
              <path d={expenseAreaPath} fill="url(#expenseAreaGrad)" />

              {/* Line: Income */}
              <path
                d={incomeLinePath}
                fill="none"
                stroke="#10b981"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Line: Expenses */}
              <path
                d={expenseLinePath}
                fill="none"
                stroke="#f43f5e"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Points for end values */}
              {cumulativePoints.length > 0 && (
                <>
                  <circle
                    cx={getX(daysInMonth)}
                    cy={getY(summary.total_income)}
                    r="4"
                    fill="#10b981"
                    stroke="#090a0f"
                    strokeWidth="2"
                  />
                  <circle
                    cx={getX(daysInMonth)}
                    cy={getY(summary.total_expenses)}
                    r="4"
                    fill="#f43f5e"
                    stroke="#090a0f"
                    strokeWidth="2"
                  />
                </>
              )}
            </svg>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          {/* Donut Graphic */}
          <div className="flex flex-col items-center justify-center relative">
            <svg viewBox="0 0 200 200" className="w-48 h-48 sm:w-56 sm:h-56">
              {donutSegments.map((seg) => (
                <path
                  key={seg.category}
                  d={seg.pathData}
                  fill={seg.color}
                  opacity={hoveredCategory === null || hoveredCategory === seg.category ? 1 : 0.3}
                  className="transition-all duration-200 cursor-pointer hover:scale-[1.02] origin-center"
                  onMouseEnter={() => setHoveredCategory(seg.category)}
                  onMouseLeave={() => setHoveredCategory(null)}
                />
              ))}
            </svg>

            {/* Center Label */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                {hoveredCategory || (isPt ? 'Total Gastos' : 'Total Spent')}
              </span>
              <span className="text-base sm:text-lg font-bold font-mono text-white tabular-nums">
                {hoveredCategory
                  ? formatCurrency(summary.category_breakdown[hoveredCategory] || 0, currency, lang)
                  : formatCurrency(summary.total_expenses, currency, lang)}
              </span>
            </div>
          </div>

          {/* Donut Legend */}
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {donutSegments.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                {isPt ? 'Nenhuma despesa para exibir no gráfico.' : 'No expenses to display.'}
              </p>
            ) : (
              donutSegments.map((seg) => (
                <div
                  key={seg.category}
                  onMouseEnter={() => setHoveredCategory(seg.category)}
                  onMouseLeave={() => setHoveredCategory(null)}
                  className={`flex items-center justify-between text-xs p-1.5 rounded transition-colors cursor-pointer ${
                    hoveredCategory === seg.category ? 'bg-white/10' : 'hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                    <span className="text-slate-300 font-medium">{seg.category}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono">
                    <span className="text-slate-400 text-[11px]">{seg.percentage}%</span>
                    <strong className="text-slate-200 tabular-nums">
                      {formatCurrency(seg.amount, currency, lang)}
                    </strong>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Proportional Balance Bar */}
      <div className="mt-4 pt-4 border-t border-white/5">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-slate-400 font-medium">
            {isPt ? 'Composição da Receita' : 'Income Composition'}
          </span>
          <span className="font-mono text-slate-400 text-[11px]">
            {isPt ? '100% da Receita' : '100% Income'} ({formatCurrency(summary.total_income, currency, lang)})
          </span>
        </div>
        <div className="h-3 w-full bg-white/5 rounded-full overflow-hidden flex">
          {summary.total_income > 0 ? (
            <>
              {/* Fixed */}
              <div
                style={{ width: `${Math.min(100, (summary.total_fixed / summary.total_income) * 100)}%` }}
                className="bg-orange-500 transition-all"
                title={`${isPt ? 'Gastos Fixos' : 'Fixed Costs'}: ${formatCurrency(
                  summary.total_fixed,
                  currency,
                  lang
                )}`}
              />
              {/* Variable */}
              <div
                style={{ width: `${Math.min(100, (summary.total_variable / summary.total_income) * 100)}%` }}
                className="bg-sky-500 transition-all"
                title={`${isPt ? 'Gastos Variáveis' : 'Variable Costs'}: ${formatCurrency(
                  summary.total_variable,
                  currency,
                  lang
                )}`}
              />
              {/* Savings/Free Balance */}
              <div
                style={{ width: `${Math.max(0, (summary.net_balance / summary.total_income) * 100)}%` }}
                className="bg-emerald-500 transition-all"
                title={`${isPt ? 'Saldo Livre Poupado' : 'Free Balance'}: ${formatCurrency(
                  Math.max(0, summary.net_balance),
                  currency,
                  lang
                )}`}
              />
            </>
          ) : (
            <div className="w-full bg-white/10" />
          )}
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1.5">
          <span className="text-orange-400">
            ● {isPt ? 'Fixos' : 'Fixed'}: {summary.total_income > 0 ? ((summary.total_fixed / summary.total_income) * 100).toFixed(0) : 0}%
          </span>
          <span className="text-sky-400">
            ● {isPt ? 'Variáveis' : 'Variable'}: {summary.total_income > 0 ? ((summary.total_variable / summary.total_income) * 100).toFixed(0) : 0}%
          </span>
          <span className="text-emerald-400">
            ● {isPt ? 'Poupança Livre' : 'Free Savings'}: {summary.savings_rate.toFixed(0)}%
          </span>
        </div>
      </div>
    </div>
  );
};
