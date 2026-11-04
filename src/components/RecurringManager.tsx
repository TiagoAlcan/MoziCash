import React, { useState } from 'react';
import { Plus, Edit2, Trash2, Repeat, Loader2, X, Check, Pause, Play } from 'lucide-react';
import type { CurrencyCode, LanguageCode, Meta, RecurringInput, RecurringItem, RecurringType } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';

interface Props {
  items: RecurringItem[];
  meta: Meta;
  currency: CurrencyCode;
  lang: LanguageCode;
  autoOpenType?: RecurringType | null;
  onCreate: (item: RecurringInput) => Promise<void>;
  onUpdate: (id: string, item: RecurringInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const emptyForm = (type: RecurringType, meta: Meta): RecurringInput => ({
  type,
  title: '',
  description: '',
  amount: 0,
  category: meta.categories[type][0],
  day_of_month: type === 'income' ? 5 : 10,
  active: true,
});

export const RecurringManager: React.FC<Props> = ({
  items,
  meta,
  currency,
  lang,
  autoOpenType,
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const isPt = lang === 'pt';
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<RecurringInput | null>(autoOpenType ? emptyForm(autoOpenType, meta) : null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openNew = (type: RecurringType) => {
    setEditingId(null);
    setError(null);
    setForm(emptyForm(type, meta));
  };

  const openEdit = (item: RecurringItem) => {
    const { id, ...rest } = item;
    setEditingId(id);
    setError(null);
    setForm(rest);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (!form.title.trim() || !form.description.trim()) {
      setError(isPt ? 'Título e descrição são obrigatórios.' : 'Title and description are required.');
      return;
    }
    if (!(form.amount > 0)) {
      setError(isPt ? 'Informe um valor positivo.' : 'Enter a positive amount.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = { ...form, amount: Math.round(form.amount * 100) / 100 };
      if (editingId) await onUpdate(editingId, payload);
      else await onCreate(payload);
      setForm(null);
      setEditingId(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item: RecurringItem) => {
    const ok = window.confirm(
      isPt
        ? `Excluir "${item.title}" dos recorrentes? Lançamentos já feitos continuam no extrato.`
        : `Delete "${item.title}"? Existing entries stay in the ledger.`
    );
    if (ok) await onDelete(item.id);
  };

  const groups: { type: RecurringType; label: string; color: string }[] = [
    { type: 'income', label: isPt ? 'Receitas recorrentes' : 'Recurring income', color: 'text-emerald-400' },
    { type: 'fixed', label: isPt ? 'Gastos fixos recorrentes' : 'Recurring fixed expenses', color: 'text-orange-400' },
  ];

  const monthlyTotal = (type: RecurringType) =>
    items.filter((i) => i.type === type && i.active).reduce((acc, i) => acc + i.amount, 0);

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-white/10 bg-[#12141c] p-4 sm:p-5">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Repeat className="w-4 h-4 text-cyan-400" />
          {isPt ? 'Receitas e gastos recorrentes' : 'Recurring income and expenses'}
        </h2>
        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
          {isPt
            ? 'Cadastre uma vez o que se repete todo mês (salário, aluguel, internet, assinaturas...). No início de cada mês o MoziCash sugere esses lançamentos para você confirmar com um clique — e ajustar o valor se mudou.'
            : 'Register once what repeats every month. Each month MoziCash suggests these entries for you to confirm with one click.'}
        </p>
        <div className="grid grid-cols-2 gap-3 mt-4">
          <div className="p-3 rounded-lg bg-white/[0.03] border border-white/5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">{isPt ? 'Receita recorrente' : 'Recurring income'}</div>
            <div className="text-lg font-bold font-mono text-emerald-400 tabular-nums">
              {formatCurrency(monthlyTotal('income'), currency, lang)}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-white/[0.03] border border-white/5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">{isPt ? 'Fixos recorrentes' : 'Recurring fixed'}</div>
            <div className="text-lg font-bold font-mono text-orange-400 tabular-nums">
              {formatCurrency(monthlyTotal('fixed'), currency, lang)}
            </div>
          </div>
        </div>
      </div>

      {form && (
        <form onSubmit={submit} className="rounded-xl border border-cyan-500/30 bg-[#12141c] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              {editingId ? (isPt ? 'Editar recorrente' : 'Edit recurring') : isPt ? 'Novo recorrente' : 'New recurring'}
            </h3>
            <button type="button" onClick={() => setForm(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer" aria-label={isPt ? 'Fechar' : 'Close'}>
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{error}</div>}

          <div className="grid grid-cols-2 gap-2">
            {(['income', 'fixed'] as RecurringType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setForm({ ...form, type, category: meta.categories[type][0] })}
                className={`py-2 text-xs font-bold rounded-lg border cursor-pointer ${
                  form.type === type
                    ? type === 'income'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                    : 'bg-white/5 text-slate-400 border-white/5'
                }`}
              >
                {type === 'income' ? (isPt ? 'Receita' : 'Income') : isPt ? 'Gasto fixo' : 'Fixed expense'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs text-slate-300">
              {isPt ? 'Título' : 'Title'} <span className="text-cyan-400">*</span>
              <input
                required
                maxLength={80}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={form.type === 'income' ? (isPt ? 'Ex.: Salário' : 'e.g. Salary') : isPt ? 'Ex.: Aluguel' : 'e.g. Rent'}
                className="mt-1 w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </label>
            <label className="block text-xs text-slate-300">
              {isPt ? 'Categoria' : 'Category'} <span className="text-cyan-400">*</span>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="mt-1 w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
              >
                {meta.categories[form.type].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-slate-300">
              {isPt ? 'Valor mensal' : 'Monthly amount'} ({currency}) <span className="text-cyan-400">*</span>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={form.amount || ''}
                onChange={(e) => setForm({ ...form, amount: e.target.value === '' ? 0 : Number(e.target.value) })}
                className="mt-1 w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
              />
            </label>
            <label className="block text-xs text-slate-300">
              {form.type === 'income' ? (isPt ? 'Dia do recebimento' : 'Pay day') : isPt ? 'Dia do vencimento' : 'Due day'}{' '}
              <span className="text-cyan-400">*</span>
              <input
                type="number"
                required
                min={1}
                max={31}
                value={form.day_of_month}
                onChange={(e) => setForm({ ...form, day_of_month: Number(e.target.value) })}
                className="mt-1 w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
              />
            </label>
          </div>
          <label className="block text-xs text-slate-300">
            {isPt ? 'Descrição' : 'Description'} <span className="text-cyan-400">*</span>
            <textarea
              required
              rows={2}
              maxLength={500}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={isPt ? 'Ex.: Salário líquido da empresa X' : 'e.g. Net salary from company X'}
              className="mt-1 w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 resize-none"
            />
          </label>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setForm(null)} className="flex-1 py-2 rounded-lg bg-white/5 text-slate-300 text-xs font-semibold cursor-pointer">
              {isPt ? 'Cancelar' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {isPt ? 'Salvar' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {groups.map((group) => {
        const list = items.filter((i) => i.type === group.type);
        return (
          <div key={group.type} className="rounded-xl border border-white/10 bg-[#12141c] overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <h3 className={`text-xs font-bold uppercase tracking-wider ${group.color}`}>{group.label}</h3>
              <button
                onClick={() => openNew(group.type)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {isPt ? 'Adicionar' : 'Add'}
              </button>
            </div>
            {list.length === 0 ? (
              <div className="px-4 py-6 text-xs text-slate-500 text-center">
                {isPt ? 'Nenhum item cadastrado.' : 'No items yet.'}
              </div>
            ) : (
              <ul className="divide-y divide-white/5">
                {list.map((item) => (
                  <li key={item.id} className={`px-4 py-3 flex items-center justify-between gap-3 ${item.active ? '' : 'opacity-50'}`}>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{item.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {item.category} · {isPt ? 'todo dia' : 'every'} {item.day_of_month}
                        {!item.active && ` · ${isPt ? 'pausado' : 'paused'}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className={`font-mono text-sm font-bold tabular-nums mr-2 ${group.color}`}>
                        {formatCurrency(item.amount, currency, lang)}
                      </span>
                      <button
                        onClick={() => onUpdate(item.id, { ...item, active: !item.active }).catch(() => undefined)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                        title={item.active ? (isPt ? 'Pausar' : 'Pause') : isPt ? 'Reativar' : 'Resume'}
                      >
                        {item.active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => openEdit(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                        title={isPt ? 'Editar' : 'Edit'}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => remove(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title={isPt ? 'Excluir' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
};
