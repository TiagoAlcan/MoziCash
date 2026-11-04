import React, { useState } from 'react';
import { FinancialSummary, CurrencyCode, LanguageCode } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';
import { PieChart, TrendingUp, Compass, ChevronRight, X, Lightbulb, CheckCircle, AlertTriangle } from 'lucide-react';

interface TipsAndObservationsProps {
  summary: FinancialSummary;
  currency: CurrencyCode;
  lang: LanguageCode;
  onOpenBudgets: () => void;
}

interface DetailModalData {
  title: string;
  badge: string;
  badgeType: 'safe' | 'warning' | 'info';
  summaryText: string;
  fullExplanation: string;
  metric1: { label: string; value: string };
  metric2: { label: string; value: string };
  recommendation: string;
}

export const TipsAndObservations: React.FC<TipsAndObservationsProps> = ({
  summary,
  currency,
  lang,
  onOpenBudgets,
}) => {
  const isPt = lang === 'pt';
  const [selectedDetail, setSelectedDetail] = useState<DetailModalData | null>(null);

  const totalIncome = summary.total_income || 1;
  const fixedRatio = (summary.total_fixed / totalIncome) * 100;
  const variableRatio = (summary.total_variable / totalIncome) * 100;

  // Encontrar maior categoria de despesa
  let topCategory = '';
  let topCategoryAmount = 0;
  for (const [cat, val] of Object.entries(summary.category_breakdown)) {
    if (val > topCategoryAmount) {
      topCategory = cat;
      topCategoryAmount = val;
    }
  }

  // Dias decorridos do mês selecionado (mês passado = todos; mês atual = até hoje) — calculado no backend
  const currentDay = summary.elapsed_days;
  const dailySpendAverage = summary.daily_variable_average;

  // Briefing 1: Regra 50-30-20
  const item1: DetailModalData = {
    title: isPt ? 'Equilíbrio da Regra 50-30-20' : '50-30-20 Rule Balance',
    badge: `${fixedRatio.toFixed(0)}% ${isPt ? 'Fixos' : 'Fixed'}`,
    badgeType: fixedRatio <= 50 ? 'safe' : 'warning',
    summaryText:
      fixedRatio <= 50
        ? isPt
          ? 'Custos fixos controlados dentro da margem ideal.'
          : 'Fixed expenses well within healthy boundaries.'
        : isPt
          ? 'Gastos fixos acima do patamar recomendado de 50%.'
          : 'Fixed costs exceed the 50% golden threshold.',
    fullExplanation: isPt
      ? `A consagrada metodologia 50-30-20 recomenda destinar até 50% dos seus rendimentos a gastos fixos essenciais (moradia, saúde, contas), 30% a despesas variáveis de estilo de vida e ao menos 20% para poupança e investimentos. Seus gastos fixos consomem atualmente ${fixedRatio.toFixed(
          1
        )}% da receita.`
      : `The 50-30-20 rule recommends allocating up to 50% of income to fixed essentials, 30% to variable lifestyle, and 20% to savings. Your fixed commitments currently absorb ${fixedRatio.toFixed(
          1
        )}% of total income.`,
    metric1: {
      label: isPt ? 'Despesas Variáveis' : 'Variable Spending',
      value: `${variableRatio.toFixed(1)}%`,
    },
    metric2: {
      label: isPt ? 'Taxa Poupada' : 'Saved Ratio',
      value: summary.savings_rate === null ? '—' : `${summary.savings_rate.toFixed(1)}%`,
    },
    recommendation:
      fixedRatio <= 50
        ? isPt
          ? 'Mantenha essa margem para garantir previsibilidade e alimentar sua reserva.'
          : 'Keep this steady margin to protect cash flow and feed emergency savings.'
        : isPt
          ? 'Renegocie contratos de internet, tarifas e assinaturas para reduzir o peso recorrente.'
          : 'Review and renegotiate recurring subscriptions and utility plans to free up cash.',
  };

  // Briefing 2: Ritmo Diário
  const item2: DetailModalData = {
    title: isPt ? 'Ritmo Diário de Consumo' : 'Daily Spend Velocity',
    badge: `${formatCurrency(dailySpendAverage, currency, lang)}/${isPt ? 'dia' : 'day'}`,
    badgeType: 'info',
    summaryText: isPt
      ? `Média de despesas variáveis por dia no mês corrente.`
      : `Average variable spending per day this month.`,
    fullExplanation: isPt
      ? `Com base nos ${currentDay} dias decorridos neste mês, seu desembolso médio em despesas variáveis (alimentação, transporte, lazer) é de ${formatCurrency(
          dailySpendAverage,
          currency,
          lang
        )} por dia, totalizando ${formatCurrency(summary.total_variable, currency, lang)} acumulados.`
      : `Based on the ${currentDay} days elapsed this month, your average daily variable spend is ${formatCurrency(
          dailySpendAverage,
          currency,
          lang
        )}, adding up to ${formatCurrency(summary.total_variable, currency, lang)} in variable purchases so far.`,
    metric1: {
      label: isPt ? 'Projeção variáveis no mês' : 'Projected variable (month)',
      value: formatCurrency(summary.projected_variable, currency, lang),
    },
    metric2: {
      label: isPt ? 'Dias Analisados' : 'Days Evaluated',
      value: `${currentDay} ${isPt ? 'dias' : 'days'}`,
    },
    recommendation: isPt
      ? 'Acompanhar a média diária ajuda a antecipar se o mês fechará no azul antes de fazer novas compras.'
      : 'Monitoring daily velocity helps you adjust shopping pacing before the month closes.',
  };

  // Briefing 3: Maior Centro de Custo
  const topCatPct = summary.total_expenses > 0 ? (topCategoryAmount / summary.total_expenses) * 100 : 0;
  const item3: DetailModalData = {
    title: isPt ? 'Maior Centro de Custo' : 'Largest Cost Center',
    badge: topCategory || 'N/A',
    badgeType: 'info',
    summaryText: topCategory
      ? isPt
        ? `${topCategory} concentra ${topCatPct.toFixed(0)}% das suas despesas totais.`
        : `${topCategory} represents ${topCatPct.toFixed(0)}% of total expenses.`
      : isPt
      ? 'Sem despesas cadastradas.'
      : 'No expenses logged.',
    fullExplanation: topCategory
      ? isPt
        ? `A categoria "${topCategory}" é o seu maior polo de gastos este mês, com ${formatCurrency(
            topCategoryAmount,
            currency,
            lang
          )} desembolsados (${topCatPct.toFixed(1)}% do orçamento total consumido).`
        : `"${topCategory}" is your top expenditure category this month, absorbing ${formatCurrency(
            topCategoryAmount,
            currency,
            lang
          )} (${topCatPct.toFixed(1)}% of your total spending).`
      : isPt
      ? 'Lance seus gastos para diagnosticar onde seu dinheiro está sendo alocado.'
      : 'Log expenses to diagnose where your cash flow is going.',
    metric1: {
      label: isPt ? 'Total na Categoria' : 'Category Total',
      value: formatCurrency(topCategoryAmount, currency, lang),
    },
    metric2: {
      label: isPt ? '% das Despesas' : '% of Outflows',
      value: `${topCatPct.toFixed(1)}%`,
    },
    recommendation: isPt
      ? 'Defina um teto orçamentário específico para esta categoria na aba de Orçamentos.'
      : 'Set a dedicated spending limit for this category under Budgets & Alerts.',
  };

  return (
    <>
      <div className="rounded-xl border border-white/10 bg-[#12141c] p-4 flex flex-col justify-between h-full">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/5">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white tracking-tight">
              {isPt ? 'Dicas & Observações' : 'Insights & Briefing'}
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            {isPt ? 'Clique para expandir' : 'Click to inspect'}
          </span>
        </div>

        {/* 3 Compact Briefing Rows */}
        <div className="divide-y divide-white/5 my-1">
          {/* Item 1: 50-30-20 */}
          <div
            onClick={() => setSelectedDetail(item1)}
            className="py-2.5 px-2 -mx-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <PieChart className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span className="truncate">{item1.title}</span>
              </span>
              <span
                className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                  fixedRatio <= 50 ? 'text-emerald-400 bg-emerald-500/10' : 'text-amber-400 bg-amber-500/10'
                }`}
              >
                {item1.badge}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400 truncate">
                {item1.summaryText}
              </p>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 transition-colors shrink-0" />
            </div>
          </div>

          {/* Item 2: Ritmo Diário */}
          <div
            onClick={() => setSelectedDetail(item2)}
            className="py-2.5 px-2 -mx-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="truncate">{item2.title}</span>
              </span>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded text-cyan-400 bg-cyan-500/10 shrink-0">
                {item2.badge}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400 truncate">
                {item2.summaryText}
              </p>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 transition-colors shrink-0" />
            </div>
          </div>

          {/* Item 3: Maior Centro de Custo */}
          <div
            onClick={() => setSelectedDetail(item3)}
            className="py-2.5 px-2 -mx-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="truncate">{item3.title}</span>
              </span>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded text-indigo-300 bg-indigo-500/10 shrink-0">
                {item3.badge}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400 truncate">
                {item3.summaryText}
              </p>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 transition-colors shrink-0" />
            </div>
          </div>
        </div>

        {/* Footer Quick Action */}
        <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px]">
          <span className="text-slate-400">{isPt ? 'Limites de gastos:' : 'Spending limits:'}</span>
          <button
            onClick={onOpenBudgets}
            className="text-cyan-400 hover:text-cyan-300 font-semibold cursor-pointer underline"
          >
            {isPt ? 'Gerenciar Tetos →' : 'Manage Caps →'}
          </button>
        </div>
      </div>

      {/* Modal de Detalhe Completo ao Clicar */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#12141c] border border-white/10 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl relative">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 block mb-0.5">
                  {isPt ? 'Diagnóstico Financeiro Detalhado' : 'In-depth Financial Diagnosis'}
                </span>
                <h4 className="text-base font-bold text-white">
                  {selectedDetail.title}
                </h4>
              </div>
              <button
                onClick={() => setSelectedDetail(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {selectedDetail.fullExplanation}
            </p>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/5">
              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                  {selectedDetail.metric1.label}
                </span>
                <span className="text-sm font-bold font-mono text-cyan-400 tabular-nums">
                  {selectedDetail.metric1.value}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                  {selectedDetail.metric2.label}
                </span>
                <span className="text-sm font-bold font-mono text-emerald-400 tabular-nums">
                  {selectedDetail.metric2.value}
                </span>
              </div>
            </div>

            {/* Recommendation Box */}
            <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-xs">
              <span className="font-bold text-cyan-300 block mb-1">
                {isPt ? '💡 Recomendação Prática:' : '💡 Actionable Recommendation:'}
              </span>
              <span className="text-slate-200 leading-relaxed">
                {selectedDetail.recommendation}
              </span>
            </div>

            <button
              onClick={() => setSelectedDetail(null)}
              className="w-full py-2 bg-white/10 hover:bg-white/15 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {isPt ? 'Entendido / Fechar' : 'Understood / Close'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
