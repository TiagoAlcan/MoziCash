import React, { useState } from 'react';
import { CurrencyCode, LanguageCode } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';
import { Wallet, Sparkles, Check, ArrowRight, ShieldCheck } from 'lucide-react';

interface InitialIncomeSetupProps {
  currentIncome: number;
  onSaveIncome: (amount: number, title: string, date: string, description?: string) => Promise<void>;
  currency: CurrencyCode;
  lang: LanguageCode;
  selectedMonth: string;
  isModal?: boolean;
  onClose?: () => void;
}

export const InitialIncomeSetup: React.FC<InitialIncomeSetupProps> = ({
  currentIncome,
  onSaveIncome,
  currency,
  lang,
  selectedMonth,
  isModal = false,
  onClose,
}) => {
  const isPt = lang === 'pt';

  const defaultDate = `${selectedMonth || new Date().toISOString().slice(0, 7)}-05`;
  const [amount, setAmount] = useState<number | ''>(currentIncome > 0 ? currentIncome : '');
  const [title, setTitle] = useState(isPt ? 'Salário Mensal / Renda Recorrente' : 'Monthly Recurring Income');
  const [date, setDate] = useState(defaultDate);
  const [description, setDescription] = useState(
    isPt ? 'Receita recorrente base para o mês todo' : 'Baseline recurring income for the whole month'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) {
      setError(isPt ? 'Por favor insira um valor válido de receita.' : 'Please enter a valid income amount.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSaveIncome(Number(amount), title, date, description);
      if (onClose) onClose();
    } catch (err: any) {
      setError(err.message || 'Erro ao registrar receita recorrente');
    } finally {
      setIsSubmitting(false);
    }
  };

  const content = (
    <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-b from-[#131926] via-[#10131d] to-[#0c0e15] p-5 sm:p-7 shadow-2xl relative overflow-hidden">
      {/* Decorative background glow */}
      <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="flex items-start justify-between gap-4 mb-4 relative z-10">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-md shadow-cyan-500/20">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" />
              {isPt ? 'Página Inicial · Ponto de Partida' : 'Home · Starting Point'}
            </span>
            <h3 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
              {isPt
                ? 'Quanto dinheiro você tem para o mês todo?'
                : 'How much money do you have for the whole month?'}
            </h3>
          </div>
        </div>
      </div>

      <p className="text-xs sm:text-sm text-slate-300 mb-6 leading-relaxed relative z-10 max-w-2xl">
        {isPt
          ? 'Cadastre a sua receita recorrente mensal (salário, faturamento ou pró-labore). Este é o valor inicial que servirá de base para calcular seus saldos, ritmo de gastos, limites e projeções financeiras.'
          : 'Define your recurring monthly income (salary, baseline earnings). This is your initial available balance to compute daily spending pace, budgets, and savings.'}
      </p>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Main amount input */}
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-200 mb-1.5">
              {isPt ? 'Valor da Receita Recorrente Mensal' : 'Recurring Monthly Income Amount'} ({currency}) <span className="text-cyan-400">*</span>
            </label>
            <div className="relative">
              <input
                type="number"
                step="0.01"
                min="1"
                required
                autoFocus={isModal}
                value={amount}
                onChange={(e) => setAmount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder={isPt ? 'Ex: 5000,00' : 'e.g. 5000.00'}
                className="w-full bg-[#090a0f] border-2 border-cyan-500/40 rounded-xl px-4 py-3 text-base sm:text-lg font-mono font-bold text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 shadow-inner"
              />
              {amount !== '' && Number(amount) > 0 && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-emerald-400 font-bold hidden sm:block">
                  {formatCurrency(Number(amount), currency, lang)}
                </div>
              )}
            </div>
          </div>

          {/* Date */}
          <div className="sm:col-span-1">
            <label className="block text-xs font-semibold text-slate-200 mb-1.5">
              {isPt ? 'Data de Disponibilidade' : 'Credit Date'} <span className="text-cyan-400">*</span>
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-[#090a0f] border border-white/10 rounded-xl px-3 py-3 text-xs sm:text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        {/* Title */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {isPt ? 'Origem / Título da Renda' : 'Income Title / Source'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isPt ? 'Ex: Salário CLT, Freelance Fixo...' : 'e.g. Salary, Recurring earnings...'}
              className="w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {isPt ? 'Observação / Descrição' : 'Notes / Description'}
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={isPt ? 'Detalhes sobre a renda...' : 'Details about this income...'}
              className="w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        {/* Action Button */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {isPt
                ? 'Você poderá atualizar esta renda a qualquer momento no cabeçalho.'
                : 'You can update this recurring income anytime in the header.'}
            </span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {isModal && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                {isPt ? 'Fechar' : 'Close'}
              </button>
            )}
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-cyan-500/25 active:scale-95 transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>
                {currentIncome > 0
                  ? isPt
                    ? 'Atualizar Receita do Mês'
                    : 'Update Monthly Income'
                  : isPt
                  ? 'Definir Receita & Iniciar Mês'
                  : 'Set Income & Start Month'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
        <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto">
          {content}
        </div>
      </div>
    );
  }

  return content;
};
