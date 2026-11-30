import React, { useState, useEffect } from 'react';
import type { CurrencyCode, LanguageCode, Meta, Transaction, TransactionInput, TransactionType } from '../types/financial.ts';
import { translations } from '../services/i18n.ts';
import { localToday } from '../utils/dates.ts';
import { X, Check, Sparkles, Loader2, AlertCircle, MessageCircle } from 'lucide-react';

interface TransactionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (tx: TransactionInput, id?: string) => Promise<void>;
  initialTransaction?: Transaction | null;
  /** Lançamento já interpretado pelo Mozi, aberto aqui para ajustes finos. */
  initialDraft?: TransactionInput | null;
  /** Abre o Mozi (registro por voz ou texto livre). */
  onOpenAssistant?: () => void;
  meta: Meta;
  currency: CurrencyCode;
  lang: LanguageCode;
}

type Field = 'title' | 'date' | 'description' | 'amount' | 'category';

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialTransaction,
  initialDraft,
  onOpenAssistant,
  meta,
  currency,
  lang,
}) => {
  const t = translations[lang];
  const isPt = lang === 'pt';
  const [error, setError] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<Set<Field>>(new Set());

  // Os 5 campos obrigatórios + tipo
  const [type, setType] = useState<TransactionType>('variable');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(localToday());
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number | ''>('');
  const [category, setCategory] = useState<string>(meta.categories.variable[0]);
  const [paid, setPaid] = useState(false);
  const [makeRecurring, setMakeRecurring] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = () => {
    setType('variable');
    setTitle('');
    setDate(localToday());
    setDescription('');
    setAmount('');
    setCategory(meta.categories.variable[0]);
    setPaid(false);
    setMakeRecurring(false);
    setError(null);
    setHighlight(new Set());
  };

  useEffect(() => {
    if (!isOpen) return;
    if (initialTransaction) {
      resetForm();
      setType(initialTransaction.type);
      setTitle(initialTransaction.title);
      setDate(initialTransaction.date);
      setDescription(initialTransaction.description || '');
      setAmount(initialTransaction.amount);
      setCategory(initialTransaction.category);
      setPaid(initialTransaction.paid);
    } else {
      resetForm();
      if (initialDraft) {
        setType(initialDraft.type);
        setTitle(initialDraft.title);
        setDate(initialDraft.date);
        setDescription(initialDraft.description);
        setAmount(initialDraft.amount > 0 ? initialDraft.amount : '');
        setCategory(
          meta.categories[initialDraft.type].includes(initialDraft.category)
            ? initialDraft.category
            : meta.categories[initialDraft.type][0],
        );
        if (!(initialDraft.amount > 0)) setHighlight(new Set<Field>(['amount']));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTransaction, initialDraft, isOpen]);

  const changeType = (next: TransactionType) => {
    setType(next);
    if (!meta.categories[next].includes(category)) setCategory(meta.categories[next][0]);
    if (next === 'variable') setMakeRecurring(false);
  };

  const unmark = (field: Field) => {
    if (highlight.has(field)) {
      const next = new Set(highlight);
      next.delete(field);
      setHighlight(next);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing = new Set<Field>();
    if (!title.trim()) missing.add('title');
    if (!date) missing.add('date');
    if (!description.trim()) missing.add('description');
    if (amount === '' || !(Number(amount) > 0)) missing.add('amount');
    if (!category) missing.add('category');
    if (missing.size) {
      setHighlight(missing);
      setError(isPt ? 'Preencha todos os campos obrigatórios (valor maior que zero).' : 'Fill in all required fields (amount above zero).');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSave(
        {
          type,
          title: title.trim(),
          date,
          description: description.trim(),
          amount: Math.round(Number(amount) * 100) / 100,
          category,
          paid: type === 'fixed' ? paid : false,
          make_recurring: !initialTransaction && type !== 'variable' ? makeRecurring : false,
        },
        initialTransaction?.id
      );
      onClose();
    } catch (err: any) {
      setError(err.message || (isPt ? 'Erro ao salvar.' : 'Could not save.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const inputClass = (field: Field) =>
    `w-full bg-app border rounded-lg px-3 py-2 text-xs text-fg placeholder-slate-500 focus:outline-none focus:border-accent-500 ${
      highlight.has(field) ? 'border-warn-400 ring-1 ring-warn-400/40' : 'border-ink/10'
    }`;

  const typeButtons: { value: TransactionType; label: string; active: string }[] = [
    { value: 'variable', label: isPt ? 'Gasto variável' : 'Variable expense', active: 'bg-variable-500/20 text-variable-300 border-variable-500/40' },
    { value: 'fixed', label: isPt ? 'Gasto fixo' : 'Fixed expense', active: 'bg-fixed-500/20 text-fixed-300 border-fixed-500/40' },
    { value: 'income', label: isPt ? 'Receita' : 'Income', active: 'bg-income-500/20 text-income-300 border-income-500/40' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="bg-surface border border-ink/10 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-ink/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-accent-500/10 text-accent-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 id="tx-modal-title" className="text-base font-bold text-fg">
                {initialTransaction ? (isPt ? 'Editar lançamento' : 'Edit entry') : isPt ? 'Novo lançamento' : 'New entry'}
              </h2>
              <span className="text-xs text-slate-400">{isPt ? 'Receitas, fixos e variáveis' : 'Income, fixed and variable'}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={isPt ? 'Fechar' : 'Close'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-fg hover:bg-ink/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-danger-500/15 border border-danger-500/30 text-danger-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {!initialTransaction && !initialDraft && onOpenAssistant && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAssistant();
              }}
              className="w-full flex items-center gap-2 p-3 rounded-lg bg-accent-500/10 border border-accent-500/25 text-accent-300 text-xs text-left hover:bg-accent-500/15 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>
                {isPt
                  ? 'Prefere só falar ou escrever “almoço 32 reais”? Peça ao Mozi que ele preenche tudo para você.'
                  : 'Rather just say or type “lunch 12 dollars”? Ask Mozi and it fills everything in for you.'}
              </span>
            </button>
          )}

          {/* Formulário com os 5 campos obrigatórios (sempre revisado antes de salvar) */}
          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400">
                {initialDraft ? t.reviewExtracted : t.manualInputTitle}
              </span>
              <span className="text-xs text-accent-400">{isPt ? 'Todos os campos são obrigatórios' : 'All fields required'}</span>
            </div>

            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={isPt ? 'Tipo de lançamento' : 'Entry type'}>
              {typeButtons.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  role="radio"
                  aria-checked={type === b.value}
                  onClick={() => changeType(b.value)}
                  className={`py-2 px-2 text-xs font-bold rounded-lg border transition-all cursor-pointer text-center ${
                    type === b.value ? b.active : 'bg-ink/5 text-slate-400 border-ink/5 hover:text-fg'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="tx-title" className="block text-xs font-medium text-slate-300 mb-1">
                {t.title} <span className="text-accent-400">*</span>
              </label>
              <input
                id="tx-title"
                type="text"
                maxLength={80}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  unmark('title');
                }}
                placeholder={isPt ? 'Ex.: Almoço, Salário, Internet...' : 'e.g. Lunch, Salary...'}
                className={inputClass('title')}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tx-date" className="block text-xs font-medium text-slate-300 mb-1">
                  {t.date} <span className="text-accent-400">*</span>
                </label>
                <input
                  id="tx-date"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    unmark('date');
                  }}
                  className={inputClass('date')}
                />
              </div>
              <div>
                <label htmlFor="tx-amount" className="block text-xs font-medium text-slate-300 mb-1">
                  {t.amount} ({currency}) <span className="text-accent-400">*</span>
                </label>
                <input
                  id="tx-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value === '' ? '' : parseFloat(e.target.value));
                    unmark('amount');
                  }}
                  placeholder="0,00"
                  className={`${inputClass('amount')}`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="tx-category" className="block text-xs font-medium text-slate-300 mb-1">
                {t.category} <span className="text-accent-400">*</span>
              </label>
              <select
                id="tx-category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  unmark('category');
                }}
                className={`${inputClass('category')} cursor-pointer`}
              >
                {meta.categories[type].map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tx-description" className="block text-xs font-medium text-slate-300 mb-1">
                {t.description} <span className="text-accent-400">*</span>
              </label>
              <textarea
                id="tx-description"
                rows={2}
                maxLength={500}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  unmark('description');
                }}
                placeholder={isPt ? 'Detalhes da transação (onde, para quê...)' : 'Details (where, what for...)'}
                className={`${inputClass('description')} resize-none`}
              />
            </div>

            {type === 'fixed' && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="accent-fixed-500" />
                {isPt ? 'Já está pago' : 'Already paid'}
              </label>
            )}

            {type !== 'variable' && !initialTransaction && (
              <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer p-2.5 rounded-lg bg-ink/[0.03] border border-ink/5">
                <input
                  type="checkbox"
                  checked={makeRecurring}
                  onChange={(e) => setMakeRecurring(e.target.checked)}
                  className="accent-accent-500 mt-0.5"
                />
                <span>
                  <strong className="text-fg">{isPt ? 'Repete todo mês' : 'Repeats monthly'}</strong>
                  <span className="block text-slate-400">
                    {isPt
                      ? `Nos próximos meses o MoziCash vai sugerir este lançamento no dia ${date ? Number(date.slice(8, 10)) : ''} para você só confirmar.`
                      : `In the next months MoziCash will suggest this entry on day ${date ? Number(date.slice(8, 10)) : ''}.`}
                  </span>
                </span>
              </label>
            )}

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2 rounded-lg bg-ink/5 hover:bg-ink/10 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 py-2 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{t.save}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
