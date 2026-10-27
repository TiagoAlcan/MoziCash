import React, { useState, useEffect } from 'react';
import { Transaction, TransactionType, TransactionCategory, LanguageCode, CurrencyCode } from '../types/financial.ts';
import { translations, formatCurrency } from '../services/i18n.ts';
import { AiService } from '../services/aiService.ts';
import { Mic, MicOff, MessageSquare, Edit3, X, Check, Sparkles, Loader2, AlertCircle } from 'lucide-react';

interface TransactionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (tx: Omit<Transaction, 'id'> & { id?: string }) => Promise<void>;
  initialTransaction?: Transaction | null;
  initialMode?: 'voice' | 'chat' | 'manual';
  currency: CurrencyCode;
  lang: LanguageCode;
  onOpenRecurringIncomeSetup?: () => void;
}

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialTransaction,
  initialMode = 'manual',
  currency,
  lang,
  onOpenRecurringIncomeSetup,
}) => {
  const t = translations[lang];
  const isPt = lang === 'pt';

  const [activeTab, setActiveTab] = useState<'voice' | 'chat' | 'manual'>(initialMode);
  const [isRecording, setIsRecording] = useState(false);
  const [speechRecognizer, setSpeechRecognizer] = useState<{ stop: () => void } | null>(null);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuccessMessage, setAiSuccessMessage] = useState<string | null>(null);

  // Form Fields (Required 5 fields + Type)
  const todayStr = new Date().toISOString().split('T')[0];
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayStr);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number | ''>('');
  const [category, setCategory] = useState<string>('Alimentação');
  const [type, setType] = useState<TransactionType>('variable');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (initialTransaction) {
      setTitle(initialTransaction.title);
      setDate(initialTransaction.date);
      setDescription(initialTransaction.description || '');
      setAmount(initialTransaction.amount);
      setCategory(initialTransaction.category);
      setType(initialTransaction.type);
      setActiveTab('manual');
    } else {
      resetForm();
      setActiveTab(initialMode);
    }
  }, [initialTransaction, initialMode, isOpen]);

  const resetForm = () => {
    setTitle('');
    setDate(new Date().toISOString().split('T')[0]);
    setDescription('');
    setAmount('');
    setCategory('Alimentação');
    setType('variable');
    setVoiceTranscript('');
    setChatInput('');
    setAiError(null);
    setAiSuccessMessage(null);
  };

  const handleStartVoice = () => {
    setAiError(null);
    setVoiceTranscript('');
    setIsRecording(true);

    const rec = AiService.startSpeechRecognition(
      async (transcript) => {
        setIsRecording(false);
        setVoiceTranscript(transcript);
        await processNaturalLanguageText(transcript);
      },
      (errorMsg) => {
        setIsRecording(false);
        setAiError(errorMsg);
      },
      isPt ? 'pt-BR' : 'en-US'
    );

    if (rec) {
      setSpeechRecognizer(rec);
    } else {
      setIsRecording(false);
    }
  };

  const handleStopVoice = () => {
    if (speechRecognizer) {
      speechRecognizer.stop();
    }
    setIsRecording(false);
  };

  const processNaturalLanguageText = async (text: string) => {
    if (!text.trim()) return;
    setIsAiProcessing(true);
    setAiError(null);
    try {
      const result = await AiService.parseExpenseText(text);
      setTitle(result.title || '');
      setDate(result.date || todayStr);
      setDescription(result.description || '');
      setAmount(result.amount || '');
      setCategory(result.category || 'Outros');
      setType(result.type || 'variable');
      setAiSuccessMessage(
        isPt
          ? 'Dados extraídos com sucesso! Revise os campos e clique em Salvar.'
          : 'Data extracted successfully! Review fields and click Save.'
      );
    } catch (err: any) {
      setAiError(isPt ? 'Erro ao interpretar a entrada com IA.' : 'Error interpreting with AI.');
    } finally {
      setIsAiProcessing(false);
    }
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    await processNaturalLanguageText(chatInput);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setAiError(isPt ? 'Por favor insira um título.' : 'Please enter a title.');
      return;
    }
    if (!amount || Number(amount) <= 0) {
      setAiError(isPt ? 'Por favor informe um valor positivo.' : 'Please enter a positive amount.');
      return;
    }
    if (!date) {
      setAiError(isPt ? 'Por favor selecione uma data.' : 'Please select a date.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave({
        id: initialTransaction ? initialTransaction.id : undefined,
        title: title.trim(),
        date,
        description: description.trim(),
        amount: Number(amount),
        category,
        type,
      });
      onClose();
    } catch (err: any) {
      setAiError(err.message || 'Erro ao salvar transação');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const categoriesList: TransactionCategory[] = [
    'Salário',
    'Freelance',
    'Investimentos',
    'Moradia',
    'Contas',
    'Alimentação',
    'Transporte',
    'Saúde',
    'Educação',
    'Lazer',
    'Assinaturas',
    'Compras',
    'Outros',
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#12141c] border border-white/10 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                {initialTransaction
                  ? isPt
                    ? 'Editar Lançamento'
                    : 'Edit Entry'
                  : isPt
                  ? 'Novo Lançamento Financeiro'
                  : 'New Financial Entry'}
              </h2>
              <span className="text-xs text-slate-400">
                {isPt ? 'Receitas, Fixos & Variáveis' : 'Income, Fixed & Variable'}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="px-5 pt-3 pb-2 border-b border-white/5 flex gap-1 bg-[#0d0f16]">
          <button
            type="button"
            onClick={() => setActiveTab('voice')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'voice'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{isPt ? 'Comando de Voz' : 'Voice Input'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'chat'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{isPt ? 'Chat Inteligente' : 'Smart Chat'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('manual')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'manual'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{isPt ? 'Manual' : 'Manual'}</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Notifications */}
          {aiError && (
            <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{aiError}</span>
            </div>
          )}

          {aiSuccessMessage && (
            <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{aiSuccessMessage}</span>
            </div>
          )}

          {/* TAB 1: Voice Recording */}
          {activeTab === 'voice' && (
            <div className="text-center py-4 space-y-4 bg-white/[0.02] rounded-xl border border-white/5 p-4">
              <p className="text-xs text-slate-300 max-w-sm mx-auto leading-relaxed">
                {t.voicePrompt}
              </p>

              <div className="flex justify-center items-center py-2">
                <button
                  type="button"
                  onClick={isRecording ? handleStopVoice : handleStartVoice}
                  className={`w-16 h-16 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-lg ${
                    isRecording
                      ? 'bg-rose-500 text-white animate-pulse shadow-rose-500/40 ring-4 ring-rose-500/30'
                      : 'bg-gradient-to-tr from-cyan-500 to-blue-600 text-white hover:scale-105 shadow-cyan-500/30'
                  }`}
                  title={isRecording ? t.listeningStop : t.listening}
                >
                  {isRecording ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
                </button>
              </div>

              <div className="text-xs font-medium">
                {isRecording ? (
                  <span className="text-rose-400 font-bold flex items-center justify-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                    {t.listening}
                  </span>
                ) : isAiProcessing ? (
                  <span className="text-cyan-400 flex items-center justify-center gap-1.5">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t.interpretingAI}
                  </span>
                ) : voiceTranscript ? (
                  <span className="text-slate-300 italic">"{voiceTranscript}"</span>
                ) : (
                  <span className="text-slate-500">
                    {isPt ? 'Aperte o microfone para começar' : 'Press mic to start'}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Chat Natural Language */}
          {activeTab === 'chat' && (
            <form onSubmit={handleChatSubmit} className="space-y-3 bg-white/[0.02] rounded-xl border border-white/5 p-4">
              <label className="block text-xs font-medium text-slate-300">
                {t.chatPrompt}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={t.chatPlaceholder}
                  className="flex-1 bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="submit"
                  disabled={isAiProcessing || !chatInput.trim()}
                  className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm shadow-cyan-500/20"
                >
                  {isAiProcessing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{isPt ? 'Extrair' : 'Extract'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Main Form Fields (Required by user brief) */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {activeTab !== 'manual' ? t.reviewExtracted : t.manualInputTitle}
              </span>
              <span className="text-[11px] text-cyan-400 font-mono">
                5 {isPt ? 'Campos Obrigatórios' : 'Required Fields'}
              </span>
            </div>

            {/* Type selector (Gasto Variável como padrão, Gasto Fixo e Receita Extra) */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setType('variable')}
                className={`py-2 px-2 text-xs font-bold rounded-lg border transition-all cursor-pointer text-center ${
                  type === 'variable'
                    ? 'bg-sky-500/20 text-sky-300 border-sky-500/40 shadow-sm'
                    : 'bg-white/5 text-slate-400 border-white/5 hover:text-white'
                }`}
              >
                {isPt ? 'Gasto Variável' : 'Variable Expense'}
              </button>
              <button
                type="button"
                onClick={() => setType('fixed')}
                className={`py-2 px-2 text-xs font-bold rounded-lg border transition-all cursor-pointer text-center ${
                  type === 'fixed'
                    ? 'bg-orange-500/20 text-orange-300 border-orange-500/40 shadow-sm'
                    : 'bg-white/5 text-slate-400 border-white/5 hover:text-white'
                }`}
              >
                {isPt ? 'Gasto Fixo' : 'Fixed Expense'}
              </button>
              <button
                type="button"
                onClick={() => setType('income')}
                className={`py-2 px-2 text-xs font-bold rounded-lg border transition-all cursor-pointer text-center ${
                  type === 'income'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm'
                    : 'bg-white/5 text-slate-400 border-white/5 hover:text-white'
                }`}
              >
                {isPt ? 'Receita Extra' : 'Extra Income'}
              </button>
            </div>

            {/* Contextual guidance if user chooses Receita Extra */}
            {type === 'income' && (
              <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-300 flex items-start justify-between gap-2">
                <span>
                  {isPt
                    ? '💡 Sua receita recorrente para o mês todo é definida na tela inicial. Use este botão para receitas adicionais (ex: freelance, bônus).'
                    : '💡 Your baseline recurring income for the whole month is set on the home screen. Use this for extra earnings.'}
                </span>
                {onOpenRecurringIncomeSetup && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRecurringIncomeSetup();
                    }}
                    className="font-bold underline text-white hover:text-cyan-300 shrink-0 cursor-pointer"
                  >
                    {isPt ? 'Ajustar Renda Base' : 'Set Baseline'}
                  </button>
                )}
              </div>
            )}

            {/* Field 1: Título */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t.title} <span className="text-cyan-400">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isPt ? 'Ex: Almoço no Restaurante, Salário, Internet...' : 'e.g. Lunch at Restaurant, Salary...'}
                className="w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            {/* Field 2 & 4: Data & Valor */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t.date} <span className="text-cyan-400">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t.amount} ({currency}) <span className="text-cyan-400">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                  placeholder="0.00"
                  className="w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Field 5: Categoria */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t.category} <span className="text-cyan-400">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 cursor-pointer"
              >
                {categoriesList.map((cat) => (
                  <option key={cat} value={cat}>
                    {t.categories[cat] || cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Field 3: Descrição */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t.description}
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={isPt ? 'Detalhes opcionais sobre a transação...' : 'Optional notes about the transaction...'}
                className="w-full bg-[#090a0f] border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 resize-none"
              />
            </div>

            {/* Submit button */}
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
                disabled={isSubmitting}
                className="flex-1 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-semibold shadow-md shadow-cyan-500/20 flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 active:scale-95"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>{t.save}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
