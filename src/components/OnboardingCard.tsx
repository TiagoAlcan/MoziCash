import React from 'react';
import { Wallet, Repeat, ArrowRight } from 'lucide-react';
import type { LanguageCode, RecurringType } from '../types/financial.ts';

interface Props {
  lang: LanguageCode;
  onStart: (type: RecurringType) => void;
}

/** Exibido enquanto o usuário não cadastrou nenhum item recorrente. */
export const OnboardingCard: React.FC<Props> = ({ lang, onStart }) => {
  const isPt = lang === 'pt';
  return (
    <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-b from-[#131926] via-[#10131d] to-[#0c0e15] p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shrink-0">
          <Wallet className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold text-white tracking-tight">
            {isPt ? 'Comece pelo que se repete todo mês' : 'Start with what repeats every month'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed max-w-2xl">
            {isPt
              ? 'Cadastre uma única vez sua receita mensal (salário, pró-labore) e seus gastos fixos (aluguel, internet, plano de saúde, assinaturas). Todo mês o MoziCash sugere esses lançamentos e você só confirma — sem digitar tudo de novo.'
              : 'Register your monthly income and fixed expenses once. Every month MoziCash suggests them and you just confirm.'}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
        <button
          onClick={() => onStart('income')}
          className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 text-sm font-semibold cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Repeat className="w-4 h-4" />
            {isPt ? 'Cadastrar receita recorrente' : 'Add recurring income'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
        <button
          onClick={() => onStart('fixed')}
          className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/30 text-orange-200 text-sm font-semibold cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Repeat className="w-4 h-4" />
            {isPt ? 'Cadastrar gasto fixo recorrente' : 'Add recurring fixed expense'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
