import React from 'react';
import type { LanguageCode, RecurringType } from '../types/financial.ts';

interface Props {
  lang: LanguageCode;
  onStart: (type: RecurringType) => void;
}

/** Exibido enquanto o usuário não cadastrou nenhum item recorrente. */
export const OnboardingCard: React.FC<Props> = ({ lang, onStart }) => {
  const isPt = lang === 'pt';
  const steps = [
    {
      type: 'income' as const,
      dot: 'bg-income-500',
      title: isPt ? 'Sua receita mensal' : 'Your monthly income',
      body: isPt ? 'Salário, pró-labore, aluguel recebido.' : 'Salary, owner’s draw, rent received.',
      action: isPt ? 'Cadastrar receita' : 'Add income',
    },
    {
      type: 'fixed' as const,
      dot: 'bg-fixed-500',
      title: isPt ? 'Seus gastos fixos' : 'Your fixed expenses',
      body: isPt ? 'Aluguel, internet, plano de saúde, assinaturas.' : 'Rent, internet, health plan, subscriptions.',
      action: isPt ? 'Cadastrar gasto fixo' : 'Add fixed expense',
    },
  ];

  return (
    <section className="rounded-xl border border-ink/10 bg-surface p-5 sm:p-6">
      <h2 className="text-xl font-bold text-fg tracking-tight">
        {isPt ? 'Comece pelo que se repete todo mês' : 'Start with what repeats every month'}
      </h2>
      <p className="text-sm text-slate-400 mt-1 max-w-2xl leading-relaxed">
        {isPt
          ? 'Cadastre uma vez. Todo mês o MoziCash sugere esses lançamentos e você só confirma.'
          : 'Add them once. Every month MoziCash suggests them and you just confirm.'}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 mt-5">
        {steps.map((s) => (
          <div key={s.type} className="flex flex-col items-start gap-2 border-t border-ink/10 pt-4">
            <h3 className="flex items-center gap-2 font-semibold text-fg">
              <span className={`w-2.5 h-2.5 rounded-full ${s.dot}`} />
              {s.title}
            </h3>
            <p className="text-sm text-slate-400">{s.body}</p>
            <button
              onClick={() => onStart(s.type)}
              className="mt-1 px-3.5 py-2 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-sm font-semibold cursor-pointer"
            >
              {s.action}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
};
