import React, { useState } from 'react';
import type { Transaction, TransactionType, CurrencyCode, LanguageCode } from '../types/financial.ts';
import { translations, formatCurrency, formatDate } from '../services/i18n.ts';
import { Search, Edit2, Trash2, ArrowDownLeft, ArrowUpRight, Lock, FileSpreadsheet, Printer, Repeat, CircleCheck, Circle } from 'lucide-react';

interface TransactionListProps {
  transactions: Transaction[];
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => Promise<void>;
  onTogglePaid: (tx: Transaction) => Promise<void>;
  onExportCSV: () => void;
  onExportPDF: () => void;
  currency: CurrencyCode;
  lang: LanguageCode;
  selectedMonth: string;
  setSelectedMonth: (m: string) => void;
}

export const TransactionList: React.FC<TransactionListProps> = ({
  transactions,
  onEdit,
  onDelete,
  onTogglePaid,
  onExportCSV,
  onExportPDF,
  currency,
  lang,
  selectedMonth,
  setSelectedMonth,
}) => {
  const t = translations[lang];
  const isPt = lang === 'pt';

  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Categories extracted from transactions
  const uniqueCategories = Array.from(new Set(transactions.map((t) => t.category))).sort();

  // Filtered transactions
  const filtered = transactions.filter((tx) => {
    if (filterType !== 'all' && tx.type !== filterType) return false;
    if (filterCategory !== 'all' && tx.category !== filterCategory) return false;
    if (selectedMonth && !tx.date.startsWith(selectedMonth)) return false;
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const matchTitle = (tx.title || '').toLowerCase().includes(term);
      const matchDesc = (tx.description || '').toLowerCase().includes(term);
      const matchCat = (tx.category || '').toLowerCase().includes(term);
      return matchTitle || matchDesc || matchCat;
    }
    return true;
  });

  const handleDelete = async (id: string) => {
    if (window.confirm(isPt ? 'Deseja realmente excluir este lançamento?' : 'Are you sure you want to delete this entry?')) {
      setDeletingId(id);
      try {
        await onDelete(id);
      } finally {
        setDeletingId(null);
      }
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-[#12141c] overflow-hidden">
      {/* Top Filter Bar */}
      <div className="p-4 sm:p-5 border-b border-white/10 space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              {t.navTransactions}
            </h3>
            <span className="text-xs text-slate-400">
              {filtered.length} {isPt ? (filtered.length === 1 ? 'registro' : 'registros') : filtered.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>

          {/* Export buttons */}
          <div className="flex items-center gap-2 self-stretch sm:self-auto">
            <button
              onClick={onExportCSV}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-xs font-semibold transition-colors cursor-pointer"
              title={t.exportCSV}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>CSV</span>
            </button>
            <button
              onClick={onExportPDF}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-xs font-semibold transition-colors cursor-pointer"
              title={t.exportPDF}
            >
              <Printer className="w-3.5 h-3.5 text-cyan-400" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-1">
          {/* Search text */}
          <div className="sm:col-span-2 relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full bg-[#090a0f] border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Month Filter */}
          <div className="sm:col-span-1">
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-full bg-[#090a0f] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Category Dropdown */}
          <div className="sm:col-span-1">
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full bg-[#090a0f] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-cyan-500 cursor-pointer"
            >
              <option value="all">{isPt ? 'Todas Categorias' : 'All Categories'}</option>
              {uniqueCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Type Segmented Controls */}
        <div className="flex items-center gap-1 pt-1 overflow-x-auto">
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              filterType === 'all'
                ? 'bg-white/15 text-white'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {t.all}
          </button>
          <button
            onClick={() => setFilterType('income')}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              filterType === 'income'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {t.incomePlural}
          </button>
          <button
            onClick={() => setFilterType('fixed')}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              filterType === 'fixed'
                ? 'bg-orange-500/20 text-orange-300 border border-orange-500/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {t.fixedPlural}
          </button>
          <button
            onClick={() => setFilterType('variable')}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              filterType === 'variable'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {t.variablePlural}
          </button>
        </div>
      </div>

      {/* Table for Desktop / Card List for Mobile */}
      {filtered.length === 0 ? (
        <div className="text-center py-12 px-4 text-slate-500 text-xs">
          {t.noTransactions}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0c0e14] text-slate-400 uppercase text-[10px] tracking-wider border-b border-white/5">
              <tr>
                <th className="py-3 px-4 font-semibold">{t.title}</th>
                <th className="py-3 px-4 font-semibold">{t.date}</th>
                <th className="py-3 px-4 font-semibold">{t.category}</th>
                <th className="py-3 px-4 font-semibold">{t.type}</th>
                <th className="py-3 px-4 font-semibold text-right">{t.amount}</th>
                <th className="py-3 px-4 font-semibold text-right">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filtered.map((tx) => {
                const isIncome = tx.type === 'income';
                const isFixed = tx.type === 'fixed';

                return (
                  <tr
                    key={tx.id}
                    className="hover:bg-white/[0.02] transition-colors group"
                  >
                    {/* Título & Descrição */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        {tx.title}
                        {tx.recurring_id && (
                          <Repeat className="w-3 h-3 text-slate-500" aria-label={isPt ? 'Recorrente' : 'Recurring'} />
                        )}
                      </div>
                      {tx.description && (
                        <div className="text-[11px] text-slate-400 truncate max-w-xs sm:max-w-md">
                          {tx.description}
                        </div>
                      )}
                    </td>

                    {/* Data */}
                    <td className="py-3 px-4 text-slate-400 font-mono whitespace-nowrap">
                      {formatDate(tx.date, lang)}
                    </td>

                    {/* Categoria */}
                    <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                      {tx.category}
                    </td>

                    {/* Tipo */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="flex items-center gap-1.5 text-[11px]">
                        {isIncome ? (
                          <>
                            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-400">{t.income}</span>
                          </>
                        ) : isFixed ? (
                          <button
                            type="button"
                            onClick={() => onTogglePaid(tx)}
                            className="flex items-center gap-1.5 cursor-pointer group/paid"
                            title={isPt ? 'Marcar como pago/pendente' : 'Toggle paid/pending'}
                          >
                            <Lock className="w-3.5 h-3.5 text-orange-400" />
                            <span className="text-orange-400">{t.fixed}</span>
                            {tx.paid ? (
                              <span className="flex items-center gap-0.5 text-emerald-400">
                                <CircleCheck className="w-3.5 h-3.5" />
                                {isPt ? 'pago' : 'paid'}
                              </span>
                            ) : (
                              <span className="flex items-center gap-0.5 text-slate-400 group-hover/paid:text-white">
                                <Circle className="w-3.5 h-3.5" />
                                {isPt ? 'pendente' : 'pending'}
                              </span>
                            )}
                          </button>
                        ) : (
                          <>
                            <ArrowDownLeft className="w-3.5 h-3.5 text-sky-400" />
                            <span className="text-sky-400">{t.variable}</span>
                          </>
                        )}
                      </span>
                    </td>

                    {/* Valor */}
                    <td className="py-3 px-4 text-right font-mono font-bold whitespace-nowrap tabular-nums">
                      <span className={isIncome ? 'text-emerald-400' : isFixed ? 'text-orange-400' : 'text-sky-400'}>
                        {isIncome ? '+' : '-'} {formatCurrency(tx.amount, currency, lang)}
                      </span>
                    </td>

                    {/* Ações */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => onEdit(tx)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                          title={t.edit}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(tx.id)}
                          disabled={deletingId === tx.id}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
                          title={t.delete}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
