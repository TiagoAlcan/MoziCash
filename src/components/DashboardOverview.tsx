import React from 'react';
import { FinancialSummary, CurrencyCode, LanguageCode } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';
import { ArrowDownRight, ArrowUpRight, Wallet, Lock, ShoppingBag, PiggyBank } from 'lucide-react';

interface DashboardOverviewProps {
  summary: FinancialSummary;
  currency: CurrencyCode;
  lang: LanguageCode;
  onEditRecurringIncome?: () => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  summary,
  currency,
  lang,
  onEditRecurringIncome,
}) => {
  const isPt = lang === 'pt';

  return (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
      {/* 1. Receita Mensal */}
      <div className="col-span-1 rounded-xl border border-white/10 bg-[#12141c] p-4 flex flex-col justify-between group hover:border-cyan-500/30 transition-colors">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider">
            {isPt ? 'Receita do Mês' : 'Monthly Income'}
          </span>
          <div className="flex items-center gap-1">
            {onEditRecurringIncome && (
              <button
                type="button"
                onClick={onEditRecurringIncome}
                className="text-[10px] text-cyan-400 hover:text-cyan-300 font-bold bg-cyan-500/10 px-1.5 py-0.5 rounded cursor-pointer transition-colors"
                title={isPt ? 'Ajustar receita recorrente do mês' : 'Adjust recurring income'}
              >
                {summary.total_income > 0 ? (isPt ? 'Ajustar' : 'Edit') : (isPt ? '+ Definir' : '+ Set')}
              </button>
            )}
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
        </div>
        <div>
          <div className="text-lg sm:text-2xl font-bold font-mono tracking-tight text-emerald-400 tabular-nums">
            {formatCurrency(summary.total_income, currency, lang)}
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">
            {isPt ? 'Disponível no mês' : 'Available for month'}
          </span>
        </div>
      </div>

      {/* 2. Gastos Fixos */}
      <div className="col-span-1 rounded-xl border border-white/10 bg-[#12141c] p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider">
            {isPt ? 'Gastos Fixos' : 'Fixed Expenses'}
          </span>
          <div className="p-1.5 rounded-lg bg-orange-500/10 text-orange-400">
            <Lock className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div className="text-lg sm:text-2xl font-bold font-mono tracking-tight text-orange-400 tabular-nums">
            {formatCurrency(summary.total_fixed, currency, lang)}
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">
            {summary.total_income > 0
              ? `${((summary.total_fixed / summary.total_income) * 100).toFixed(0)}% ${isPt ? 'da renda' : 'of income'}`
              : isPt
              ? 'Comprometido'
              : 'Committed'}
          </span>
        </div>
      </div>

      {/* 3. Gastos Variáveis */}
      <div className="col-span-1 rounded-xl border border-white/10 bg-[#12141c] p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider">
            {isPt ? 'Gastos Variáveis' : 'Variable Expenses'}
          </span>
          <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400">
            <ShoppingBag className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div className="text-lg sm:text-2xl font-bold font-mono tracking-tight text-sky-400 tabular-nums">
            {formatCurrency(summary.total_variable, currency, lang)}
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">
            {summary.total_income > 0
              ? `${((summary.total_variable / summary.total_income) * 100).toFixed(0)}% ${isPt ? 'da renda' : 'of income'}`
              : isPt
              ? 'Dia a dia'
              : 'Lifestyle'}
          </span>
        </div>
      </div>

      {/* 4. Saldo Líquido */}
      <div className="col-span-1 rounded-xl border border-white/10 bg-[#12141c] p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider">
            {isPt ? 'Saldo Líquido' : 'Net Balance'}
          </span>
          <div
            className={`p-1.5 rounded-lg ${
              summary.net_balance >= 0 ? 'bg-cyan-500/10 text-cyan-400' : 'bg-rose-500/10 text-rose-400'
            }`}
          >
            <Wallet className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div
            className={`text-lg sm:text-2xl font-bold font-mono tracking-tight tabular-nums ${
              summary.net_balance >= 0 ? 'text-white' : 'text-rose-400'
            }`}
          >
            {formatCurrency(summary.net_balance, currency, lang)}
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">
            {isPt ? 'Disponível em caixa' : 'Available cash'}
          </span>
        </div>
      </div>

      {/* 5. Taxa de Poupança */}
      <div className="col-span-2 lg:col-span-1 rounded-xl border border-white/10 bg-[#12141c] p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider">
            {isPt ? 'Taxa de Poupança' : 'Savings Rate'}
          </span>
          <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
            <PiggyBank className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div className="text-lg sm:text-2xl font-bold font-mono tracking-tight text-emerald-400 tabular-nums">
            {summary.savings_rate.toFixed(1)}%
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">
            {summary.savings_rate >= 20
              ? isPt
                ? 'Meta de 20% atingida'
                : '20% target reached'
              : isPt
              ? 'Meta recomendada: 20%'
              : 'Target: 20%'}
          </span>
        </div>
      </div>
    </div>
  );
};
