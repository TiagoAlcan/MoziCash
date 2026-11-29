import React, { useEffect, useState } from 'react';
import { AlertCircle, Loader2, ReceiptText, Trash2, X } from 'lucide-react';
import type { CurrencyCode, LanguageCode, Meta, Receipt } from '../types/financial.ts';
import { formatCurrency, formatDate } from '../services/i18n.ts';
import { api } from '../services/api.ts';
import { categoryColor } from './ReceiptScanModal.tsx';

interface ReceiptDetailsModalProps {
  receiptId: string | null;
  onClose: () => void;
  onDeleted: () => Promise<void>;
  meta: Meta;
  currency: CurrencyCode;
  lang: LanguageCode;
}

/** Itens de uma nota já salva, a partir de um dos lançamentos que ela gerou. */
export const ReceiptDetailsModal: React.FC<ReceiptDetailsModalProps> = ({ receiptId, onClose, onDeleted, meta, currency, lang }) => {
  const isPt = lang === 'pt';
  const M = (v: number) => formatCurrency(v, currency, lang);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!receiptId) return;
    let cancelled = false;
    setReceipt(null);
    setError(null);
    api
      .getReceipt(receiptId)
      .then((data) => !cancelled && setReceipt(data))
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : String(err)));
    return () => {
      cancelled = true;
    };
  }, [receiptId]);

  if (!receiptId) return null;

  const handleDelete = async () => {
    const question = isPt
      ? 'Excluir esta nota e todos os lançamentos que ela gerou?'
      : 'Delete this receipt and all entries it created?';
    if (!window.confirm(question)) return;
    setDeleting(true);
    try {
      await api.deleteReceipt(receiptId);
      await onDeleted();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-details-title"
    >
      <div className="bg-surface border border-ink/10 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 border-b border-ink/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-accent-500/10 text-accent-400">
              <ReceiptText className="w-4 h-4" />
            </div>
            <div>
              <h2 id="receipt-details-title" className="text-base font-bold text-fg">
                {receipt?.store_name || (isPt ? 'Nota fiscal' : 'Receipt')}
              </h2>
              {receipt && (
                <span className="text-xs text-slate-400">
                  {formatDate(receipt.purchase_date, lang)} · {receipt.item_count} {isPt ? 'itens' : 'items'}
                </span>
              )}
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
          {!receipt && !error && (
            <div className="flex justify-center py-6">
              <Loader2 className="w-5 h-5 text-accent-400 animate-spin" />
            </div>
          )}
          {receipt && (
            <>
              <ul className="divide-y divide-ink/5 text-xs">
                {receipt.items.map((item) => (
                  <li key={item.id} className="py-2 flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-1 h-6 rounded-full shrink-0" style={{ background: categoryColor(meta, item.category) }} />
                      <span className="min-w-0">
                        <span className="block text-fg truncate">
                          {item.quantity !== null && item.quantity !== 1 && (
                            <span className="text-slate-500">{Number(item.quantity).toLocaleString(isPt ? 'pt-BR' : 'en-US')}× </span>
                          )}
                          {item.description}
                        </span>
                        <span className="block text-slate-500">{item.category}</span>
                      </span>
                    </span>
                    <span className="font-semibold text-fg tabular-nums whitespace-nowrap">{M(item.amount)}</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-ink/10 pt-3 space-y-1 text-xs">
                {receipt.discount > 0 && (
                  <div className="flex justify-between text-slate-400">
                    <span>{isPt ? 'Desconto' : 'Discount'}</span>
                    <span className="tabular-nums">−{M(receipt.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-fg">
                  <span>{isPt ? 'Total da compra' : 'Purchase total'}</span>
                  <span className="tabular-nums">{M(receipt.total_amount)}</span>
                </div>
              </div>
            </>
          )}
        </div>

        {receipt && (
          <div className="px-5 py-3 border-t border-ink/10 bg-sunken flex justify-end">
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-danger-400 hover:bg-danger-500/10 cursor-pointer disabled:opacity-50"
            >
              {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              {isPt ? 'Excluir nota e lançamentos' : 'Delete receipt and entries'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
