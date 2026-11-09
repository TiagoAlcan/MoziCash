import React from 'react';
import { Check, X } from 'lucide-react';
import type { LanguageCode, RecurringType } from '../types/financial.ts';

interface Props {
  lang: LanguageCode;
  hasIncome: boolean;
  hasFixed: boolean;
  hasExpense: boolean;
  onStart: (type: RecurringType) => void;
  onLogExpense: () => void;
  onDismiss: () => void;
}

/**
 * Primeiros passos: aparece no Resumo até a pessoa cadastrar a receita, os
 * gastos fixos e o primeiro gasto do dia a dia (ou até escolher "Pular").
 */
export const OnboardingCard: React.FC<Props> = ({ lang, hasIncome, hasFixed, hasExpense, onStart, onLogExpense, onDismiss }) => {
  const isPt = lang === 'pt';
  const steps = [
    {
      done: hasIncome,
      dot: 'bg-income-500',
      title: isPt ? 'Cadastre sua receita do mês' : 'Add your monthly income',
      body: isPt ? 'Salário, pró-labore ou outra entrada fixa. Cadastre uma vez e confirme todo mês.' : 'Salary or other regular income. Add it once, confirm it monthly.',
      action: isPt ? 'Cadastrar receita' : 'Add income',
      run: () => onStart('income'),
    },
    {
      done: hasFixed,
      dot: 'bg-fixed-500',
      title: isPt ? 'Cadastre seus gastos fixos' : 'Add your fixed expenses',
      body: isPt ? 'Aluguel, internet, plano de saúde, assinaturas. Também uma vez só.' : 'Rent, internet, health plan, subscriptions. Also just once.',
      action: isPt ? 'Cadastrar gasto fixo' : 'Add fixed expense',
      run: () => onStart('fixed'),
    },
    {
      done: hasExpense,
      dot: 'bg-variable-500',
      title: isPt ? 'Registre um gasto do dia a dia' : 'Log an everyday expense',
      body: isPt ? 'Escreva do seu jeito, como “almoço 32 reais”. O app preenche o resto.' : 'Type it your way, like “lunch 12 dollars”.',
      action: isPt ? 'Registrar gasto' : 'Log expense',
      run: onLogExpense,
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;
  const nextIndex = steps.findIndex((s) => !s.done);

  return (
    <section aria-labelledby="mz-onboarding" className="rounded-xl border border-ink/10 bg-surface p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="mz-onboarding" className="text-xl font-bold text-fg tracking-tight">
            {isPt ? 'Primeiros passos' : 'Getting started'}
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            {isPt
              ? `${doneCount} de ${steps.length} concluídos. Com eles, o MoziCash mostra quanto você ainda pode gastar no mês.`
              : `${doneCount} of ${steps.length} done. With these, MoziCash shows what you can still spend this month.`}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="flex items-center gap-1 text-sm text-slate-400 hover:text-fg cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
          {isPt ? 'Pular' : 'Skip'}
        </button>
      </div>

      <div className="mt-3 h-1.5 rounded-full bg-ink/8 overflow-hidden" aria-hidden="true">
        <div className="h-full bg-accent-500 transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>

      <ol className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-4">
        {steps.map((s, i) => (
          <li key={s.title} className={`flex flex-col items-start gap-2 border-t border-ink/10 pt-4 ${s.done ? 'opacity-70' : ''}`}>
            <h3 className="flex items-center gap-2 font-semibold text-fg">
              {s.done ? (
                <span className="w-5 h-5 rounded-full bg-accent-600 text-white flex items-center justify-center">
                  <Check className="w-3.5 h-3.5" />
                </span>
              ) : (
                <span className="w-5 h-5 rounded-full border-2 border-ink/20 flex items-center justify-center text-xs text-slate-400">
                  {i + 1}
                </span>
              )}
              {s.title}
            </h3>
            <p className="text-sm text-slate-400">{s.body}</p>
            {s.done ? (
              <span className="text-sm text-accent-400 font-medium">{isPt ? 'Feito' : 'Done'}</span>
            ) : (
              <button
                onClick={s.run}
                className={`mt-1 px-3.5 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
                  i === nextIndex ? 'bg-accent-600 hover:bg-accent-700 text-white' : 'border border-ink/15 text-fg hover:bg-ink/5'
                }`}
              >
                {s.action}
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
};
