import React from 'react';
import type { FinancialSummary, CurrencyCode, LanguageCode } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';
import { ArrowUpRight, Wallet, Lock, ShoppingBag, PiggyBank, Unlock, TrendingUp } from 'lucide-react';

interface DashboardOverviewProps {
  summary: FinancialSummary;
  currency: CurrencyCode;
  lang: LanguageCode;
}

interface Card {
  label: string;
  value: string;
  hint: string;
  icon: React.ElementType;
  tone: string;
  iconBg: string;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({ summary, currency, lang }) => {
  const isPt = lang === 'pt';
  const M = (v: number) => formatCurrency(v, currency, lang);
  const pctOfIncome = (v: number) =>
    summary.total_income > 0 ? `${((v / summary.total_income) * 100).toFixed(0)}% ${isPt ? 'da receita' : 'of income'}` : '—';
  const rate = summary.savings_rate;
  const isCurrent = summary.elapsed_days > 0 && summary.elapsed_days < summary.days_in_month;

  const cards: Card[] = [
    {
      label: isPt ? 'Receitas do mês' : 'Monthly income',
      value: M(summary.total_income),
      hint: isPt ? 'Tudo que entrou' : 'Everything received',
      icon: ArrowUpRight,
      tone: 'text-emerald-400',
      iconBg: 'bg-emerald-500/10 text-emerald-400',
    },
    {
      label: isPt ? 'Gastos fixos' : 'Fixed expenses',
      value: M(summary.total_fixed),
      hint:
        summary.total_fixed_pending > 0
          ? `${M(summary.total_fixed_pending)} ${isPt ? 'a pagar' : 'pending'}`
          : pctOfIncome(summary.total_fixed),
      icon: Lock,
      tone: 'text-orange-400',
      iconBg: 'bg-orange-500/10 text-orange-400',
    },
    {
      label: isPt ? 'Saldo livre' : 'Free cash',
      value: M(summary.free_cash),
      hint: isPt ? 'Receitas − fixos' : 'Income − fixed',
      icon: Unlock,
      tone: summary.free_cash >= 0 ? 'text-cyan-300' : 'text-rose-400',
      iconBg: 'bg-cyan-500/10 text-cyan-400',
    },
    {
      label: isPt ? 'Gastos variáveis' : 'Variable expenses',
      value: M(summary.total_variable),
      hint: `${M(summary.daily_variable_average)}/${isPt ? 'dia' : 'day'}`,
      icon: ShoppingBag,
      tone: 'text-sky-400',
      iconBg: 'bg-sky-500/10 text-sky-400',
    },
    {
      label: isPt ? 'Saldo do mês' : 'Net balance',
      value: M(summary.net_balance),
      hint: isCurrent
        ? `${isPt ? 'Projeção:' : 'Projected:'} ${M(summary.projected_balance)}`
        : isPt
          ? 'Receitas − despesas'
          : 'Income − expenses',
      icon: isCurrent ? TrendingUp : Wallet,
      tone: summary.net_balance >= 0 ? 'text-white' : 'text-rose-400',
      iconBg: summary.net_balance >= 0 ? 'bg-cyan-500/10 text-cyan-400' : 'bg-rose-500/10 text-rose-400',
    },
    {
      label: isPt ? 'Taxa de poupança' : 'Savings rate',
      value: rate === null ? '—' : `${rate.toFixed(1)}%`,
      hint:
        rate === null
          ? isPt
            ? 'Cadastre a receita'
            : 'Add your income'
          : rate >= 20
            ? isPt
              ? 'Meta de 20% atingida'
              : '20% goal reached'
            : isPt
              ? 'Meta recomendada: 20%'
              : 'Target: 20%',
      icon: PiggyBank,
      tone: rate === null ? 'text-slate-400' : rate < 0 ? 'text-rose-400' : 'text-emerald-400',
      iconBg: 'bg-emerald-500/10 text-emerald-400',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
      {cards.map(({ label, value, hint, icon: Icon, tone, iconBg }) => (
        <div key={label} className="rounded-xl border border-white/10 bg-[#12141c] p-4 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between text-slate-400 mb-2 gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider truncate">{label}</span>
            <div className={`p-1.5 rounded-lg shrink-0 ${iconBg}`}>
              <Icon className="w-4 h-4" />
            </div>
          </div>
          <div className="min-w-0">
            <div className={`text-base sm:text-xl font-bold font-mono tracking-tight tabular-nums truncate ${tone}`}>{value}</div>
            <span className="text-[11px] text-slate-500 mt-1 block truncate">{hint}</span>
          </div>
        </div>
      ))}
    </div>
  );
};
