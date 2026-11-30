import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, Check, FolderOpen, ImageUp, Loader2, Plus, ReceiptText, RotateCcw, Trash2, Webcam, X } from 'lucide-react';
import { WebcamCapture } from './WebcamCapture.tsx';
import type { CurrencyCode, LanguageCode, Meta, ReceiptItem, ReceiptSaveResult } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';
import { api } from '../services/api.ts';
import { prepareReceiptImage } from '../utils/image.ts';
import { localToday } from '../utils/dates.ts';

// Uma cor fixa por categoria de gasto variável (mesmos tons dos gráficos, legíveis nos dois temas).
const CATEGORY_COLORS = ['#3f8f86', '#2e6da4', '#c98a22', '#b4566f', '#6d5bd0', '#7a8f3a', '#8a6a4f', '#6b7b72'];

export const categoryColor = (meta: Meta, category: string) => {
  const index = meta.categories.variable.indexOf(category);
  return CATEGORY_COLORS[(index < 0 ? meta.categories.variable.length - 1 : index) % CATEGORY_COLORS.length];
};

interface ReceiptScanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (result: ReceiptSaveResult) => Promise<void>;
  meta: Meta;
  currency: CurrencyCode;
  lang: LanguageCode;
}

type Step = 'pick' | 'reading' | 'review';
// Valores ficam como texto durante a edição (mantém "28.90" com o zero final e permite apagar o campo).
type DraftItem = Omit<ReceiptItem, 'amount'> & { key: number; amount: string };

let nextKey = 1;
const toDraftItem = (item: ReceiptItem): DraftItem => ({
  ...item,
  key: nextKey++,
  amount: item.amount > 0 ? item.amount.toFixed(2) : '',
});
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Celular/tablet: oferece câmera nativa e galeria. Computador: webcam e explorador de arquivos. */
const isMobileDevice = () => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const ipadOs = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || ipadOs;
};
const hasCameraApi = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

export const ReceiptScanModal: React.FC<ReceiptScanModalProps> = ({ isOpen, onClose, onSaved, meta, currency, lang }) => {
  const isPt = lang === 'pt';
  const M = (v: number) => formatCurrency(v, currency, lang);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>('pick');
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [storeName, setStoreName] = useState('');
  const [date, setDate] = useState(localToday());
  const [items, setItems] = useState<DraftItem[]>([]);
  const [discount, setDiscount] = useState('');
  const [printedTotal, setPrintedTotal] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [webcamOpen, setWebcamOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const mobile = isMobileDevice();

  const reset = () => {
    setStep('pick');
    setPreview(null);
    setError(null);
    setWarnings([]);
    setStoreName('');
    setDate(localToday());
    setItems([]);
    setDiscount('');
    setPrintedTotal(null);
    setWebcamOpen(false);
    setDragging(false);
  };

  useEffect(() => {
    if (isOpen) reset();
  }, [isOpen]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  // Desktop: colar a imagem com Ctrl+V (ex.: print da nota, foto copiada do WhatsApp Web)
  useEffect(() => {
    if (!isOpen || step !== 'pick' || !meta.ai_enabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (file) {
        e.preventDefault();
        void handleFile(file);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, step, meta.ai_enabled]);

  if (!isOpen) return null;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setWebcamOpen(false);
    setStep('reading');
    try {
      const image = await prepareReceiptImage(file);
      setPreview(image.previewUrl);
      const { data } = await api.scanReceipt(image.base64, image.mimeType, lang);
      setStoreName(data.store_name ?? '');
      setDate(data.date);
      setItems(data.items.map(toDraftItem));
      setDiscount(data.discount > 0 ? data.discount.toFixed(2) : '');
      setPrintedTotal(data.printed_total);
      setWarnings(data.warnings);
      setStep('review');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStep('pick');
    }
  };

  const updateItem = (key: number, patch: Partial<DraftItem>) =>
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  // Totais recalculados ao vivo a cada edição
  const itemsTotal = round2(items.reduce((sum, i) => sum + (Number(i.amount) || 0), 0));
  const discountValue = Math.max(0, Number(discount) || 0);
  const total = round2(itemsTotal - discountValue);
  const byCategory = Object.entries(
    items.reduce<Record<string, number>>((acc, i) => {
      acc[i.category] = (acc[i.category] ?? 0) + (Number(i.amount) || 0);
      return acc;
    }, {}),
  )
    .map(([category, amount]) => ({ category, amount: round2(amount) }))
    .filter((g) => g.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const mismatch = printedTotal !== null && Math.abs(printedTotal - total) > 0.05;
  const invalidItems = items.some((i) => !i.description.trim() || !(Number(i.amount) > 0));
  const canSave = items.length > 0 && !invalidItems && total > 0 && !saving;
  const qty = (n: number) => n.toLocaleString(isPt ? 'pt-BR' : 'en-US', { maximumFractionDigits: 3 });

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      const result = await api.saveReceipt({
        store_name: storeName.trim() || null,
        date,
        discount: discountValue,
        printed_total: printedTotal,
        items: items.map(({ description, quantity, amount, category }) => ({
          description: description.trim(),
          quantity,
          amount: Number(amount),
          category,
        })),
      });
      await onSaved(result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full bg-app border border-ink/10 rounded-lg px-3 py-2 text-xs text-fg placeholder-slate-500 focus:outline-none focus:border-accent-500';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="bg-surface border border-ink/10 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-ink/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-accent-500/10 text-accent-400">
              <ReceiptText className="w-4 h-4" />
            </div>
            <div>
              <h2 id="receipt-modal-title" className="text-base font-bold text-fg">
                {isPt ? 'Escanear nota fiscal' : 'Scan receipt'}
              </h2>
              <span className="text-xs text-slate-400">
                {isPt ? 'Foto da nota → itens categorizados → lançamentos' : 'Receipt photo → categorized items → entries'}
              </span>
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

        {/* Etapas */}
        <ol className="px-5 py-2.5 border-b border-ink/5 bg-sunken flex gap-4 text-xs" aria-label={isPt ? 'Etapas' : 'Steps'}>
          {[
            isPt ? 'Foto da nota' : 'Photo',
            isPt ? 'IA lê e categoriza' : 'AI reads & categorizes',
            isPt ? 'Você revisa e salva' : 'You review & save',
          ].map((label, n) => {
            const current = step === 'pick' ? 0 : step === 'reading' ? 1 : 2;
            return (
              <li
                key={label}
                aria-current={n === current ? 'step' : undefined}
                className={`flex items-center gap-1.5 ${n === current ? 'text-fg font-semibold' : n < current ? 'text-accent-400' : 'text-slate-500'}`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                    n < current ? 'bg-accent-500/20' : n === current ? 'bg-accent-600 text-white' : 'bg-ink/10'
                  }`}
                >
                  {n < current ? <Check className="w-3 h-3" /> : n + 1}
                </span>
                <span className="hidden sm:inline">{label}</span>
              </li>
            );
          })}
        </ol>

        <div className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-danger-500/15 border border-danger-500/30 text-danger-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Escolher a foto */}
          {step === 'pick' && (
            <div className="space-y-4">
              {!meta.ai_enabled && (
                <div className="p-3 rounded-lg bg-warn-500/15 border border-warn-500/30 text-warn-300 text-xs">
                  {isPt
                    ? 'A leitura de nota fiscal usa IA, que não está configurada neste servidor. Use o lançamento por chat ou manual.'
                    : 'Receipt scanning uses AI, which is not configured on this server. Use chat or manual entry instead.'}
                </div>
              )}
              {webcamOpen ? (
                <WebcamCapture isPt={isPt} onCapture={handleFile} onCancel={() => setWebcamOpen(false)} />
              ) : mobile ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!meta.ai_enabled}
                    onClick={() => cameraInput.current?.click()}
                    className="flex flex-col items-center gap-2 p-5 rounded-xl bg-accent-600 hover:bg-accent-700 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Camera className="w-7 h-7" />
                    <span className="text-sm font-semibold">{isPt ? 'Tirar foto' : 'Take photo'}</span>
                    <span className="text-xs opacity-80">{isPt ? 'Abre a câmera do celular' : 'Opens your phone camera'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!meta.ai_enabled}
                    onClick={() => galleryInput.current?.click()}
                    className="flex flex-col items-center gap-2 p-5 rounded-xl border border-ink/15 hover:bg-ink/5 text-fg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ImageUp className="w-7 h-7 text-accent-400" />
                    <span className="text-sm font-semibold">{isPt ? 'Escolher da galeria' : 'Choose from gallery'}</span>
                    <span className="text-xs text-slate-400">{isPt ? 'Fotos e prints já salvos' : 'Saved photos and screenshots'}</span>
                  </button>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (meta.ai_enabled) setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    if (meta.ai_enabled) void handleFile(e.dataTransfer.files?.[0]);
                  }}
                  className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
                    dragging ? 'border-accent-500 bg-accent-500/10' : 'border-ink/15'
                  }`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={!meta.ai_enabled}
                      onClick={() => galleryInput.current?.click()}
                      className="flex flex-col items-center gap-2 p-5 rounded-xl bg-accent-600 hover:bg-accent-700 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <FolderOpen className="w-7 h-7" />
                      <span className="text-sm font-semibold">{isPt ? 'Escolher arquivo' : 'Choose a file'}</span>
                      <span className="text-xs opacity-80">{isPt ? 'Abre o explorador de arquivos' : 'Opens the file explorer'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!meta.ai_enabled || !hasCameraApi()}
                      onClick={() => setWebcamOpen(true)}
                      className="flex flex-col items-center gap-2 p-5 rounded-xl border border-ink/15 hover:bg-ink/5 text-fg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Webcam className="w-7 h-7 text-accent-400" />
                      <span className="text-sm font-semibold">{isPt ? 'Usar a webcam' : 'Use the webcam'}</span>
                      <span className="text-xs text-slate-400">{isPt ? 'Mostre a nota para a câmera' : 'Show the receipt to the camera'}</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-400 text-center mt-3">
                    {dragging
                      ? isPt ? 'Solte a imagem aqui' : 'Drop the image here'
                      : isPt
                        ? 'ou arraste a foto para cá · ou cole com Ctrl+V · JPG, PNG, WEBP ou HEIC'
                        : 'or drag the photo here · or paste with Ctrl+V · JPG, PNG, WEBP or HEIC'}
                  </p>
                </div>
              )}
              <input
                ref={cameraInput}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  handleFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <input
                ref={galleryInput}
                type="file"
                accept="image/*,.heic,.heif"
                className="hidden"
                onChange={(e) => {
                  handleFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <ul className="text-xs text-slate-400 space-y-1 list-disc pl-5">
                <li>{isPt ? 'Enquadre a nota inteira, do nome da loja até o total.' : 'Frame the whole receipt, from store name to total.'}</li>
                <li>{isPt ? 'Foto reta, com boa luz e sem dobras sobre os valores.' : 'Keep it flat, well lit, with no folds over prices.'}</li>
                <li>
                  {isPt
                    ? 'A foto é usada só para a leitura e não fica guardada. Você confere tudo antes de salvar.'
                    : 'The photo is only used for reading and is not stored. You check everything before saving.'}
                </li>
              </ul>
            </div>
          )}

          {/* 2. Lendo */}
          {step === 'reading' && (
            <div className="flex flex-col items-center gap-4 py-6 text-center" role="status">
              {preview && <img src={preview} alt="" className="max-h-48 rounded-lg border border-ink/10 object-contain" />}
              <div className="flex items-center gap-2 text-sm font-semibold text-accent-400">
                <Loader2 className="w-5 h-5 animate-spin" />
                {isPt ? 'Lendo os itens da nota…' : 'Reading the receipt items…'}
              </div>
              <p className="text-xs text-slate-400 max-w-xs">
                {isPt
                  ? 'A IA está transcrevendo cada item e escolhendo a categoria. Leva alguns segundos.'
                  : 'The AI is transcribing each item and picking its category. It takes a few seconds.'}
              </p>
            </div>
          )}

          {/* 3. Revisão */}
          {step === 'review' && (
            <div className="space-y-4">
              {(mismatch || warnings.includes('date_missing')) && (
                <div className="p-3 rounded-lg bg-warn-500/15 border border-warn-500/30 text-warn-300 text-xs space-y-1">
                  {mismatch && printedTotal !== null && (
                    <p>
                      {isPt
                        ? `A soma dos itens menos o desconto (${M(total)}) não bate com o total impresso na nota (${M(printedTotal)}). Confira os valores.`
                        : `Items minus discount (${M(total)}) don't match the printed total (${M(printedTotal)}). Please check the amounts.`}
                    </p>
                  )}
                  {warnings.includes('date_missing') && (
                    <p>{isPt ? 'Não consegui ler a data da compra; usei hoje. Ajuste se precisar.' : "Couldn't read the purchase date; using today. Adjust if needed."}</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-medium text-slate-300 space-y-1">
                  <span>{isPt ? 'Estabelecimento' : 'Store'}</span>
                  <input
                    value={storeName}
                    maxLength={60}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder={isPt ? 'Ex.: Mercado do bairro' : 'e.g. Corner store'}
                    className={inputClass}
                  />
                </label>
                <label className="text-xs font-medium text-slate-300 space-y-1">
                  <span>{isPt ? 'Data da compra' : 'Purchase date'}</span>
                  <input type="date" value={date} max={localToday()} onChange={(e) => setDate(e.target.value)} className={inputClass} />
                </label>
              </div>

              {/* Resumo por categoria */}
              <section className="rounded-xl border border-ink/10 p-4 space-y-3" aria-label={isPt ? 'Total por categoria' : 'Total by category'}>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-fg">{isPt ? 'Total por categoria' : 'Total by category'}</h3>
                  <span className="text-xs text-slate-400">
                    {items.length} {isPt ? (items.length === 1 ? 'item' : 'itens') : items.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                {itemsTotal > 0 && (
                  <div className="flex h-2.5 rounded-full overflow-hidden bg-ink/5" aria-hidden="true">
                    {byCategory.map((g) => (
                      <div key={g.category} style={{ width: `${(g.amount / itemsTotal) * 100}%`, background: categoryColor(meta, g.category) }} />
                    ))}
                  </div>
                )}
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                  {byCategory.map((g) => (
                    <li key={g.category} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-slate-300">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: categoryColor(meta, g.category) }} />
                        {g.category}
                      </span>
                      <span className="font-semibold text-fg tabular-nums">{M(g.amount)}</span>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-ink/10 pt-3 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>{isPt ? 'Soma dos itens' : 'Items subtotal'}</span>
                    <span className="tabular-nums">{M(itemsTotal)}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-400">
                    <label htmlFor="receipt-discount">{isPt ? 'Desconto geral' : 'Discount'}</label>
                    <input
                      id="receipt-discount"
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                      className="w-28 bg-app border border-ink/10 rounded-md px-2 py-1 text-right text-xs text-fg focus:outline-none focus:border-accent-500"
                      placeholder="0,00"
                    />
                  </div>
                  <div className="flex justify-between text-sm font-bold text-fg pt-1">
                    <span>{isPt ? 'Total da compra' : 'Purchase total'}</span>
                    <span className="tabular-nums">{M(total)}</span>
                  </div>
                </div>
              </section>

              {/* Itens */}
              <section className="space-y-2" aria-label={isPt ? 'Itens da nota' : 'Receipt items'}>
                <h3 className="text-sm font-bold text-fg">{isPt ? 'Itens lidos' : 'Items read'}</h3>
                <p className="text-xs text-slate-400">
                  {isPt
                    ? 'Corrija nome, valor ou categoria se a leitura errou. Os totais acima se atualizam na hora.'
                    : 'Fix name, amount or category if the reading got it wrong. Totals update instantly.'}
                </p>
                <ul className="divide-y divide-ink/5 rounded-xl border border-ink/10">
                  {items.map((item) => {
                    const badAmount = !(Number(item.amount) > 0);
                    return (
                      <li key={item.key} className="p-2.5 grid grid-cols-[minmax(0,1fr)_6.5rem_auto] sm:grid-cols-[minmax(0,1fr)_170px_100px_auto] gap-2 items-center">
                        <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 min-w-0">
                          <span className="w-1 self-stretch rounded-full shrink-0" style={{ background: categoryColor(meta, item.category) }} />
                          {item.quantity !== null && item.quantity !== 1 && (
                            <span className="text-[11px] text-slate-500 tabular-nums shrink-0">{qty(item.quantity)}×</span>
                          )}
                          <input
                            value={item.description}
                            maxLength={80}
                            onChange={(e) => updateItem(item.key, { description: e.target.value })}
                            aria-label={isPt ? 'Descrição do item' : 'Item description'}
                            className={`${inputClass} ${!item.description.trim() ? 'border-warn-400' : ''}`}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setItems((list) => list.filter((i) => i.key !== item.key))}
                          aria-label={isPt ? `Remover ${item.description}` : `Remove ${item.description}`}
                          className="sm:order-last p-1.5 rounded-lg text-slate-400 hover:text-danger-400 hover:bg-danger-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <select
                          value={item.category}
                          onChange={(e) => updateItem(item.key, { category: e.target.value })}
                          aria-label={isPt ? 'Categoria' : 'Category'}
                          className={`${inputClass} cursor-pointer`}
                        >
                          {meta.categories.variable.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={0.01}
                          step="0.01"
                          inputMode="decimal"
                          value={item.amount}
                          onChange={(e) => updateItem(item.key, { amount: e.target.value })}
                          aria-label={isPt ? 'Valor do item' : 'Item amount'}
                          className={`${inputClass} text-right tabular-nums ${badAmount ? 'border-warn-400 ring-1 ring-warn-400/40' : ''}`}
                        />
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  onClick={() =>
                    setItems((list) => [
                      ...list,
                      toDraftItem({ description: '', quantity: null, amount: 0, category: meta.categories.variable[0] }),
                    ])
                  }
                  className="flex items-center gap-1.5 text-xs font-semibold text-accent-400 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isPt ? 'Adicionar item que faltou' : 'Add a missing item'}
                </button>
              </section>
            </div>
          )}
        </div>

        {step === 'review' && (
          <div className="px-5 py-4 border-t border-ink/10 bg-sunken flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={reset}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-fg hover:bg-ink/5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {isPt ? 'Escanear outra nota' : 'Scan another'}
            </button>
            <div className="flex flex-col sm:items-end gap-1">
              <button
                type="button"
                onClick={handleSave}
                disabled={!canSave}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {isPt ? `Salvar compra de ${M(total)}` : `Save ${M(total)} purchase`}
              </button>
              <span className="text-[11px] text-slate-500 text-center sm:text-right">
                {invalidItems
                  ? isPt ? 'Preencha nome e valor de todos os itens.' : 'Fill in name and amount for every item.'
                  : isPt
                    ? `Cria ${byCategory.length} ${byCategory.length === 1 ? 'lançamento' : 'lançamentos'} de gasto variável, um por categoria.`
                    : `Creates ${byCategory.length} variable expense ${byCategory.length === 1 ? 'entry' : 'entries'}, one per category.`}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
