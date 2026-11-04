import React, { useState, useEffect } from 'react';
import type { CurrencyCode, LanguageCode, Meta, Transaction, TransactionInput, TransactionType } from '../types/financial.ts';
import { translations } from '../services/i18n.ts';
import { api } from '../services/api.ts';
import { isSpeechSupported, startSpeechRecognition } from '../services/speech.ts';
import { localToday } from '../utils/dates.ts';
import { Mic, MicOff, MessageSquare, Edit3, X, Check, Sparkles, Loader2, AlertCircle } from 'lucide-react';

interface TransactionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (tx: TransactionInput, id?: string) => Promise<void>;
  initialTransaction?: Transaction | null;
  initialMode?: 'voice' | 'chat' | 'manual';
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
  initialMode = 'manual',
  meta,
  currency,
  lang,
}) => {
  const t = translations[lang];
  const isPt = lang === 'pt';
  const speechOk = isSpeechSupported();

  const [activeTab, setActiveTab] = useState<'voice' | 'chat' | 'manual'>(initialMode);
  const [isRecording, setIsRecording] = useState(false);
  const [speechRecognizer, setSpeechRecognizer] = useState<{ stop: () => void } | null>(null);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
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
    setVoiceTranscript('');
    setChatInput('');
    setError(null);
    setAiNotice(null);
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
      setActiveTab('manual');
    } else {
      resetForm();
      setActiveTab(initialMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTransaction, initialMode, isOpen]);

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

  const processNaturalLanguageText = async (text: string) => {
    if (!text.trim()) return;
    setIsAiProcessing(true);
    setError(null);
    setAiNotice(null);
    try {
      const { data, source } = await api.parseEntry(text, lang);
      setType(data.type);
      setTitle(data.title || '');
      setDate(data.date || localToday());
      setDescription(data.description || text);
      setAmount(data.amount ?? '');
      setCategory(meta.categories[data.type].includes(data.category) ? data.category : meta.categories[data.type][0]);
      setHighlight(new Set(data.missing as Field[]));

      const origin =
        source === 'ia'
          ? isPt ? 'Interpretado pela IA.' : 'Parsed by AI.'
          : isPt ? 'Interpretado em modo básico (sem IA).' : 'Parsed in basic mode (no AI).';
      const missingMsg = data.missing.length
        ? isPt
          ? ' Preencha os campos destacados.'
          : ' Fill in the highlighted fields.'
        : isPt
          ? ' Revise e clique em Salvar.'
          : ' Review and click Save.';
      setAiNotice(origin + missingMsg);
    } catch (err: any) {
      setError(err.message || (isPt ? 'Erro ao interpretar a frase.' : 'Could not parse the sentence.'));
    } finally {
      setIsAiProcessing(false);
    }
  };

  const handleStartVoice = () => {
    setError(null);
    setVoiceTranscript('');
    setIsRecording(true);
    const rec = startSpeechRecognition(
      async (transcript) => {
        setIsRecording(false);
        setVoiceTranscript(transcript);
        await processNaturalLanguageText(transcript);
      },
      (message) => {
        setIsRecording(false);
        setError(message);
      },
      lang
    );
    if (rec) setSpeechRecognizer(rec);
    else setIsRecording(false);
  };

  const handleStopVoice = () => {
    speechRecognizer?.stop();
    setIsRecording(false);
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await processNaturalLanguageText(chatInput);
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
    `w-full bg-[#090a0f] border rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 ${
      highlight.has(field) ? 'border-amber-400 ring-1 ring-amber-400/40' : 'border-white/10'
    }`;

  const typeButtons: { value: TransactionType; label: string; active: string }[] = [
    { value: 'variable', label: isPt ? 'Gasto variável' : 'Variable expense', active: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
    { value: 'fixed', label: isPt ? 'Gasto fixo' : 'Fixed expense', active: 'bg-orange-500/20 text-orange-300 border-orange-500/40' },
    { value: 'income', label: isPt ? 'Receita' : 'Income', active: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  ];

  const tabs = [
    { value: 'voice' as const, icon: Mic, label: isPt ? 'Voz' : 'Voice' },
    { value: 'chat' as const, icon: MessageSquare, label: isPt ? 'Chat' : 'Chat' },
    { value: 'manual' as const, icon: Edit3, label: 'Manual' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="bg-[#12141c] border border-white/10 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 id="tx-modal-title" className="text-base font-bold text-white">
                {initialTransaction ? (isPt ? 'Editar lançamento' : 'Edit entry') : isPt ? 'Novo lançamento' : 'New entry'}
              </h2>
              <span className="text-xs text-slate-400">{isPt ? 'Receitas, fixos e variáveis' : 'Income, fixed and variable'}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={isPt ? 'Fechar' : 'Close'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Abas de entrada */}
        {!initialTransaction && (
          <div className="px-5 pt-3 pb-2 border-b border-white/5 flex gap-1 bg-[#0d0f16]">
            {tabs.map(({ value, icon: Icon, label }) => (
              <button
                key={value}
                type="button"
                onClick={() => setActiveTab(value)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeTab === value
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}

        <div className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {aiNotice && (
            <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{aiNotice}</span>
            </div>
          )}

          {/* Voz */}
          {activeTab === 'voice' && !initialTransaction && (
            <div className="text-center space-y-4 bg-white/[0.02] rounded-xl border border-white/5 p-4">
              {speechOk ? (
                <>
                  <p className="text-xs text-slate-300 max-w-sm mx-auto leading-relaxed">{t.voicePrompt}</p>
                  <div className="flex justify-center py-2">
                    <button
                      type="button"
                      onClick={isRecording ? handleStopVoice : handleStartVoice}
                      disabled={isAiProcessing}
                      className={`w-16 h-16 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-lg disabled:opacity-50 ${
                        isRecording
                          ? 'bg-rose-500 text-white animate-pulse ring-4 ring-rose-500/30'
                          : 'bg-gradient-to-tr from-cyan-500 to-blue-600 text-white hover:scale-105'
                      }`}
                      aria-label={isRecording ? t.listeningStop : t.listening}
                    >
                      {isRecording ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
                    </button>
                  </div>
                  <div className="text-xs font-medium">
                    {isRecording ? (
                      <span className="text-rose-400 font-bold">{t.listening}</span>
                    ) : isAiProcessing ? (
                      <span className="text-cyan-400 flex items-center justify-center gap-1.5">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {t.interpretingAI}
                      </span>
                    ) : voiceTranscript ? (
                      <span className="text-slate-300 italic">"{voiceTranscript}"</span>
                    ) : (
                      <span className="text-slate-500">{isPt ? 'Aperte o microfone para começar' : 'Press the mic to start'}</span>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-xs text-amber-300">
                  {isPt
                    ? 'Seu navegador não suporta entrada por voz. Use o Chrome ou o Edge, ou registre pela aba Chat.'
                    : 'Your browser does not support voice input. Use Chrome or Edge, or the Chat tab.'}{' '}
                  <button type="button" onClick={() => setActiveTab('chat')} className="underline font-semibold cursor-pointer">
                    {isPt ? 'Ir para o Chat' : 'Go to Chat'}
                  </button>
                </p>
              )}
            </div>
          )}

          {/* Chat */}
          {activeTab === 'chat' && !initialTransaction && (
            <form onSubmit={handleChatSubmit} className="space-y-3 bg-white/[0.02] rounded-xl border border-white/5 p-4">
              <label htmlFor="chat-input" className="block text-xs font-medium text-slate-300">
                {t.chatPrompt}
              </label>
              <div className="flex gap-2">
                <input
                  id="chat-input"
                  type="text"
                  maxLength={500}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={t.chatPlaceholder}
                  className="flex-1 bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="submit"
                  disabled={isAiProcessing || !chatInput.trim()}
                  className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {isAiProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>{isPt ? 'Extrair' : 'Extract'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Formulário com os 5 campos obrigatórios (sempre revisado antes de salvar) */}
          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {activeTab !== 'manual' ? t.reviewExtracted : t.manualInputTitle}
              </span>
              <span className="text-[11px] text-cyan-400">{isPt ? 'Todos os campos são obrigatórios' : 'All fields required'}</span>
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
                    type === b.value ? b.active : 'bg-white/5 text-slate-400 border-white/5 hover:text-white'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="tx-title" className="block text-xs font-medium text-slate-300 mb-1">
                {t.title} <span className="text-cyan-400">*</span>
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
                  {t.date} <span className="text-cyan-400">*</span>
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
                  {t.amount} ({currency}) <span className="text-cyan-400">*</span>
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
                  className={`${inputClass('amount')} font-mono`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="tx-category" className="block text-xs font-medium text-slate-300 mb-1">
                {t.category} <span className="text-cyan-400">*</span>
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
                {t.description} <span className="text-cyan-400">*</span>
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
                <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="accent-orange-500" />
                {isPt ? 'Já está pago' : 'Already paid'}
              </label>
            )}

            {type !== 'variable' && !initialTransaction && (
              <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer p-2.5 rounded-lg bg-white/[0.03] border border-white/5">
                <input
                  type="checkbox"
                  checked={makeRecurring}
                  onChange={(e) => setMakeRecurring(e.target.checked)}
                  className="accent-cyan-500 mt-0.5"
                />
                <span>
                  <strong className="text-white">{isPt ? 'Repete todo mês' : 'Repeats monthly'}</strong>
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
                className="flex-1 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isAiProcessing}
                className="flex-1 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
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
