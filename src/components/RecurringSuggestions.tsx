import React, { useEffect, useState } from 'react';
import { CalendarCheck, Check, Loader2, Repeat, Settings2 } from 'lucide-react';
import type { CurrencyCode, LanguageCode, RecurringItem } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';
import { formatMonthLabel } from '../utils/dates.ts';

interface Props {
  pending: RecurringItem[];
  month: string;
  currency: CurrencyCode;
  lang: LanguageCode;
  onConfirm: (items: { id: string; amount?: number }[]) => Promise<void>;
  onManage: () => void;
}

/** Sugestões do mês: itens recorrentes ainda não lançados. Nada é lançado sem confirmação. */
export const RecurringSuggestions: React.FC<Props> = ({ pending, month, currency, lang, onConfirm, onManage }) => {
  const isPt = lang === 'pt';
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    setAmounts(Object.fromEntries(pending.map((p) => [p.id, p.amount])));
  }, [pending]);

  if (pending.length === 0) return null;

  const confirm = async (ids: string[], key: string) => {
    setBusy(key);
    try {
      await onConfirm(ids.map((id) => ({ id, amount: amounts[id] > 0 ? amounts[id] : undefined })));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-xl border border-income-500/30 bg-income-950/50 p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-lg font-bold tracking-tight text-fg flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-income-400" />
            {isPt
              ? pending.length === 1
                ? `1 lançamento recorrente para ${formatMonthLabel(month, lang)}`
                : `${pending.length} lançamentos recorrentes para ${formatMonthLabel(month, lang)}`
              : `${pending.length} recurring entr${pending.length === 1 ? 'y' : 'ies'} for ${formatMonthLabel(month, lang)}`}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {isPt ? 'Confira os valores e confirme. Ajuste o valor se mudou neste mês.' : 'Check the amounts and confirm.'}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onManage}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-ink/5 hover:bg-ink/10 text-slate-300 text-xs font-semibold cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            {isPt ? 'Gerenciar' : 'Manage'}
          </button>
          <button
            onClick={() => confirm(pending.map((p) => p.id), 'all')}
            disabled={busy !== null}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-income-600 hover:bg-income-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {busy === 'all' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            {isPt ? 'Lançar todos' : 'Add all'}
          </button>
        </div>
      </div>

      <ul className="divide-y divide-ink/5">
        {pending.map((item) => (
          <li key={item.id} className="py-2 flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-2">
              <Repeat className={`w-3.5 h-3.5 shrink-0 ${item.type === 'income' ? 'text-income-400' : 'text-fixed-400'}`} />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-fg truncate">{item.title}</div>
                <div className="text-xs text-slate-400 truncate">
                  {item.category}, {isPt ? 'dia' : 'day'} {item.day_of_month}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="number"
                min="0.01"
                step="0.01"
                aria-label={isPt ? `Valor de ${item.title}` : `Amount for ${item.title}`}
                value={amounts[item.id] ?? ''}
                onChange={(e) => setAmounts({ ...amounts, [item.id]: Number(e.target.value) })}
                className="w-28 bg-app border border-ink/10 rounded-lg px-2 py-1 text-xs text-fg text-right focus:outline-none focus:border-income-500"
                title={formatCurrency(item.amount, currency, lang)}
              />
              <button
                onClick={() => confirm([item.id], item.id)}
                disabled={busy !== null}
                className="p-1.5 rounded-lg bg-income-500/15 text-income-300 hover:bg-income-500/25 cursor-pointer disabled:opacity-50"
                title={isPt ? 'Lançar' : 'Add'}
              >
                {busy === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
