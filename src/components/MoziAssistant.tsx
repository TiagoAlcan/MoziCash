import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Loader2, Mic, Pencil, ScanLine, Send, Square, X } from 'lucide-react';
import type {
  CurrencyCode,
  DraftContext,
  FinancialSummary,
  InsightsResponse,
  LanguageCode,
  Meta,
  ParseResult,
  TransactionInput,
  TransactionType,
} from '../types/financial.ts';
import { api, ApiError } from '../services/api.ts';
import { formatCurrency } from '../services/i18n.ts';
import { isSpeechSupported, startSpeechRecognition } from '../services/speech.ts';
import { isRecordingSupported, MAX_RECORDING_SECONDS, RecorderError, startRecording, type Recording } from '../utils/audio.ts';
import { impactLines, lifeImpact } from '../utils/savingsPlan.ts';
import { localToday } from '../utils/dates.ts';
import { MoziMascot } from './MoziMascot.tsx';

export type AssistantIntent = 'voice' | 'chat' | null;

interface MoziAssistantProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** Como o painel foi aberto: 'voice' já começa a gravar, 'chat' foca a caixa de texto. */
  intent: AssistantIntent;
  meta: Meta;
  summary: FinancialSummary;
  insights: InsightsResponse | null;
  currency: CurrencyCode;
  lang: LanguageCode;
  onSave: (tx: TransactionInput) => Promise<void>;
  onEditDraft: (tx: TransactionInput) => void;
  onOpenReceipt: () => void;
  onOpenSavings: () => void;
}

interface Draft extends TransactionInput {
  missingAmount: boolean;
  checks: string[];
  source: 'ia' | 'regras';
  status: 'open' | 'saving' | 'saved' | 'handed';
}

type Message =
  | { id: number; role: 'user'; text: string; voice?: boolean }
  | { id: number; role: 'bot'; text: string; lines?: string[]; chips?: Chip[] }
  | { id: number; role: 'draft'; draft: Draft; correction: boolean };

/** Mensagem ainda sem id (Omit distribuído por cada variante da união). */
type NewMessage = Message extends infer T ? (T extends Message ? Omit<T, 'id'> : never) : never;

type Chip = { label: string; action: 'expense' | 'income' | 'receipt' | 'savings' | 'month' | 'open-savings' };

let nextId = 1;
const BUBBLE_KEY = 'mozicash_mozi_bubble_seen';

const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Intenções que o Mozi responde sem precisar da IA (frases sem números). */
function detectIntent(text: string): Chip['action'] | 'help' | null {
  const t = fold(text);
  if (/\d/.test(t)) return null; // tem valor: é um lançamento
  if (/economiz|poupar|guardar dinheiro|cortar gasto|onde (posso|da pra)|\bsave\b|saving|cut (back|cost)/.test(t)) return 'savings';
  if (/como (esta|ta|anda|vai)|resumo|meu mes|saldo|quanto (sobr|gastei|tenho)|summary|how am i|balance|my month/.test(t)) return 'month';
  if (/\b(nota|cupom|recibo|foto|escanear)\b|receipt|\bscan\b/.test(t)) return 'receipt';
  if (/^(oi|ola|opa|e ai|bom dia|boa tarde|boa noite|ajuda|help|hi|hello|hey|menu)\b/.test(t)) return 'help';
  return null;
}

export const MoziAssistant: React.FC<MoziAssistantProps> = ({
  isOpen,
  onOpenChange,
  intent,
  meta,
  summary,
  insights,
  currency,
  lang,
  onSave,
  onEditDraft,
  onOpenReceipt,
  onOpenSavings,
}) => {
  const isPt = lang === 'pt';
  const M = (v: number) => formatCurrency(v, currency, lang);
  const L = (pt: string, en: string) => (isPt ? pt : en);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState<Recording | { stop: () => void; webSpeech: true } | null>(null);
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [showBubble, setShowBubble] = useState(() => {
    try {
      return sessionStorage.getItem(BUBBLE_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stopRef = useRef<() => void>(() => undefined);

  const [serverVoiceOff, setServerVoiceOff] = useState(false);
  const canRecord = meta.ai_enabled && isRecordingSupported() && !serverVoiceOff;
  const canListen = canRecord || isSpeechSupported();

  // Rascunho ativo = o último cartão ainda não salvo
  const activeDraft = [...messages].reverse().find((m): m is Extract<Message, { role: 'draft' }> => m.role === 'draft');
  const openDraft = activeDraft && activeDraft.draft.status === 'open' ? activeDraft.draft : null;

  const push = (...items: NewMessage[]) =>
    setMessages((list) => [...list, ...items.map((m) => ({ ...m, id: nextId++ }) as Message)]);

  const menuChips = (): Chip[] => [
    { label: L('💸 Registrar um gasto', '💸 Log an expense'), action: 'expense' },
    { label: L('💰 Registrar uma receita', '💰 Log income'), action: 'income' },
    { label: L('🧾 Escanear nota fiscal', '🧾 Scan a receipt'), action: 'receipt' },
    { label: L('🌱 Onde posso economizar?', '🌱 Where can I save?'), action: 'savings' },
    { label: L('📊 Como está meu mês?', '📊 How is my month?'), action: 'month' },
  ];

  // Saudação na primeira abertura
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      push({
        role: 'bot',
        text: L(
          'Oi! Eu sou o Mozi, sua notinha de estimação 💚 Como posso te ajudar hoje?',
          "Hi! I'm Mozi, your pocket money buddy 💚 How can I help you today?",
        ),
        lines: [
          L(
            'Me conte um gasto do seu jeito — por exemplo “almoço 32 reais hoje” — falando ou escrevendo. Eu confiro tudo antes de salvar.',
            'Tell me about a purchase your way — e.g. “lunch 12 dollars today” — by voice or text. I double-check everything before saving.',
          ),
        ],
        chips: menuChips(),
      });
    }
    if (isOpen) {
      setShowBubble(false);
      try {
        sessionStorage.setItem(BUBBLE_KEY, '1');
      } catch {
        /* sem armazenamento */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Ação inicial conforme o botão que abriu o painel
  useEffect(() => {
    if (!isOpen || !intent) return;
    if (intent === 'voice' && canListen) void startListening();
    else setTimeout(() => inputRef.current?.focus(), 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, intent]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  // Para a gravação ao fechar o painel
  useEffect(() => {
    if (!isOpen && recording) cancelListening();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!recording) return;
    setElapsed(0);
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 250);
    return () => window.clearInterval(timer);
  }, [recording]);

  // ------------------------------------------------------------------ Lançamentos
  const draftContext = (d: Draft | null): DraftContext | null =>
    d ? { type: d.type, title: d.title, date: d.date, amount: d.missingAmount ? null : d.amount, category: d.category } : null;

  const handleParsed = (res: ParseResult, previous: Draft | null) => {
    const { data } = res;
    const category = meta.categories[data.type].includes(data.category) ? data.category : meta.categories[data.type][0];
    const description =
      res.correction && previous ? `${previous.description} · ${data.description}`.slice(0, 500) : data.description;
    const draft: Draft = {
      type: data.type,
      title: data.title || (previous && res.correction ? previous.title : ''),
      date: data.date || localToday(),
      description,
      amount: data.amount ?? 0,
      category,
      missingAmount: data.amount == null,
      checks: res.checks ?? [],
      source: res.source,
      status: 'open',
    };
    // O cartão anterior deixa de ser editável quando um novo o substitui
    setMessages((list) =>
      list.map((m) => (m.role === 'draft' && m.draft.status === 'open' ? { ...m, draft: { ...m.draft, status: 'handed' } } : m)),
    );
    push({ role: 'draft', draft, correction: res.correction });
    if (draft.missingAmount) {
      push({ role: 'bot', text: L('Quanto foi? É só me dizer o valor, ex.: “45 reais”.', 'How much was it? Just tell me the amount, e.g. “45”.') });
    }
  };

  const sendText = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    setInput('');
    push({ role: 'user', text });

    const found = detectIntent(text);
    if (found) {
      runAction(found === 'help' ? null : found);
      return;
    }

    setBusy(true);
    try {
      const res = await api.parseEntry(text, lang, draftContext(openDraft));
      handleParsed(res, openDraft);
    } catch (err) {
      push({ role: 'bot', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const errorText = (err: unknown) =>
    `${L('Ops!', 'Oops!')} ${err instanceof Error ? err.message : String(err)}`;

  // ------------------------------------------------------------------ Voz
  const startWebSpeech = () => {
    const rec = startSpeechRecognition(
      (transcript) => {
        setRecording(null);
        if (transcript) void sendText(transcript);
        else push({ role: 'bot', text: L('Não ouvi nada. Tente de novo?', "I didn't hear anything. Try again?") });
      },
      (message) => {
        setRecording(null);
        push({
          role: 'bot',
          text: /network/i.test(message)
            ? L(
                'O reconhecimento de voz deste navegador está sem conexão com o serviço dele. Escreva a mensagem que eu entendo do mesmo jeito.',
                "This browser's speech service is unreachable. Type your message and I'll understand it just the same.",
              )
            : message,
        });
      },
      lang,
    );
    if (rec) {
      stopRef.current = rec.stop;
      setRecording({ stop: rec.stop, webSpeech: true });
    }
  };

  const startListening = async () => {
    if (recording || busy) return;
    if (!canRecord) {
      if (isSpeechSupported()) startWebSpeech();
      else push({ role: 'bot', text: L('Este navegador não grava áudio. Escreva sua mensagem.', 'This browser cannot record audio. Type instead.') });
      return;
    }
    try {
      const rec = await startRecording(isPt, setLevel, () => stopRef.current());
      stopRef.current = () => void finishRecording(rec);
      setRecording(rec);
    } catch (err) {
      push({ role: 'bot', text: err instanceof RecorderError ? err.message : errorText(err) });
    }
  };

  const finishRecording = async (rec: Recording) => {
    stopRef.current = () => undefined;
    setRecording(null);
    setLevel(0);
    setBusy(true);
    const previous = openDraft;
    try {
      const { base64 } = await rec.stop();
      const res = await api.parseVoice(base64, lang, draftContext(previous));
      push({ role: 'user', text: res.transcript ?? '', voice: true });
      handleParsed(res, previous);
    } catch (err) {
      if (err instanceof ApiError && err.status === 503 && isSpeechSupported()) {
        setServerVoiceOff(true);
        push({ role: 'bot', text: L('Vou usar o reconhecimento de voz do navegador. Fale de novo 🎤', "I'll use the browser's speech recognition. Speak again 🎤") });
      } else {
        push({ role: 'bot', text: err instanceof RecorderError ? err.message : errorText(err) });
      }
    } finally {
      setBusy(false);
    }
  };

  const stopListening = () => {
    if (recording && 'webSpeech' in recording) {
      recording.stop();
      setRecording(null);
    } else stopRef.current();
  };

  const cancelListening = () => {
    if (!recording) return;
    if ('webSpeech' in recording) recording.stop();
    else recording.cancel();
    stopRef.current = () => undefined;
    setRecording(null);
    setLevel(0);
  };

  // ------------------------------------------------------------------ Ações do cartão
  const updateDraft = (id: number, patch: Partial<Draft>) =>
    setMessages((list) => list.map((m) => (m.id === id && m.role === 'draft' ? { ...m, draft: { ...m.draft, ...patch } } : m)));

  const toInput = (d: Draft): TransactionInput => ({
    type: d.type,
    title: d.title.trim(),
    date: d.date,
    description: d.description.trim(),
    amount: Math.round(d.amount * 100) / 100,
    category: d.category,
    paid: false,
    make_recurring: false,
  });

  const confirmDraft = async (id: number, d: Draft) => {
    if (d.missingAmount || !(d.amount > 0) || !d.title.trim()) return;
    updateDraft(id, { status: 'saving' });
    try {
      await onSave(toInput(d));
      updateDraft(id, { status: 'saved' });
      push({
        role: 'bot',
        text: L(`Pronto, salvei! ✓ ${d.title} — ${M(d.amount)}.`, `Done, saved! ✓ ${d.title} — ${M(d.amount)}.`),
        chips: [
          { label: L('➕ Registrar outro', '➕ Log another'), action: 'expense' },
          { label: L('📊 Como está meu mês?', '📊 How is my month?'), action: 'month' },
        ],
      });
    } catch (err) {
      updateDraft(id, { status: 'open' });
      push({ role: 'bot', text: errorText(err) });
    }
  };

  const editDraft = (id: number, d: Draft) => {
    updateDraft(id, { status: 'handed' });
    onEditDraft({ ...toInput(d), amount: d.missingAmount ? 0 : d.amount });
  };

  // ------------------------------------------------------------------ Atalhos
  const runAction = (action: Chip['action'] | null) => {
    switch (action) {
      case 'expense':
        push({
          role: 'bot',
          text: L(
            'Me conta: o que você comprou, quanto custou e quando? Pode falar 🎤 ou escrever.',
            'Tell me: what did you buy, how much and when? Speak 🎤 or type.',
          ),
        });
        setTimeout(() => inputRef.current?.focus(), 50);
        break;
      case 'income':
        push({
          role: 'bot',
          text: L('Oba, dinheiro entrando! Ex.: “recebi 3.500 de salário dia 5”.', 'Money coming in! E.g. “got 3,500 salary on the 5th”.'),
        });
        setTimeout(() => inputRef.current?.focus(), 50);
        break;
      case 'receipt':
        push({ role: 'bot', text: L('Abrindo o leitor de nota fiscal 🧾', 'Opening the receipt scanner 🧾') });
        onOpenReceipt();
        break;
      case 'savings':
        push(savingsMessage());
        break;
      case 'month':
        push(monthMessage());
        break;
      case 'open-savings':
        onOpenSavings();
        onOpenChange(false);
        break;
      default:
        push({ role: 'bot', text: L('Posso te ajudar com:', 'I can help with:'), chips: menuChips() });
    }
  };

  const savingsMessage = (): NewMessage => {
    const impact = lifeImpact(summary, insights);
    if (!insights) {
      return { role: 'bot', text: L('Ainda estou analisando seu mês… tente de novo em instantes.', 'Still analyzing your month… try again shortly.') };
    }
    if (impact.monthly <= 0) {
      return {
        role: 'bot',
        text: L('Pelos seus números, você não tem um ponto claro de corte este mês. 👏', "From your numbers there's no clear place to cut this month. 👏"),
        lines: impact.topActions.slice(0, 2).map((i) => `• ${i.action}`),
        chips: [{ label: L('Ver análise completa', 'See full analysis'), action: 'open-savings' }],
      };
    }
    return {
      role: 'bot',
      text: L(
        `Achei ${M(impact.monthly)} por mês que você pode guardar. O que muda na sua vida:`,
        `I found ${M(impact.monthly)} a month you could keep. What it changes for you:`,
      ),
      lines: [
        ...impactLines(impact, currency, lang).map((l) => `• ${l}`),
        L('Comece por:', 'Start with:'),
        ...impact.topActions.map((i) => `→ ${i.action}${i.potential_savings > 0 ? ` (+${M(i.potential_savings)}/${L('mês', 'mo')})` : ''}`),
      ],
      chips: [{ label: L('🌱 Ver plano completo', '🌱 See full plan'), action: 'open-savings' }],
    };
  };

  const monthMessage = (): NewMessage => {
    const s = summary;
    if (s.transaction_count === 0) {
      return {
        role: 'bot',
        text: L('Este mês ainda está vazio. Que tal começar registrando sua renda?', "This month is still empty. How about logging your income first?"),
        chips: [{ label: L('💰 Registrar receita', '💰 Log income'), action: 'income' }],
      };
    }
    const lines = [
      L(`Entrou: ${M(s.total_income)}`, `In: ${M(s.total_income)}`),
      L(`Saiu: ${M(s.total_expenses)} (fixos ${M(s.total_fixed)} + variáveis ${M(s.total_variable)})`, `Out: ${M(s.total_expenses)} (fixed ${M(s.total_fixed)} + variable ${M(s.total_variable)})`),
      L(`Projeção para o fim do mês: ${M(s.projected_balance)}`, `Projected month end: ${M(s.projected_balance)}`),
    ];
    const mood =
      s.net_balance < 0
        ? L('Atenção: você gastou mais do que entrou 😬', 'Heads up: you spent more than came in 😬')
        : s.savings_rate !== null && s.savings_rate >= 20
          ? L(`Mandou bem! Está guardando ${s.savings_rate.toFixed(0)}% da renda 🎉`, `Nice! You're saving ${s.savings_rate.toFixed(0)}% of income 🎉`)
          : L('No azul, mas dá para guardar mais.', "In the green, but there's room to save more.");
    return { role: 'bot', text: mood, lines, chips: [{ label: L('🌱 Onde posso economizar?', '🌱 Where can I save?'), action: 'savings' }] };
  };

  // ------------------------------------------------------------------ Render
  const typeLabel: Record<TransactionType, string> = {
    variable: L('Gasto variável', 'Variable expense'),
    fixed: L('Gasto fixo', 'Fixed expense'),
    income: L('Receita', 'Income'),
  };
  const typeStyle: Record<TransactionType, string> = {
    variable: 'bg-variable-500/15 text-variable-300',
    fixed: 'bg-fixed-500/15 text-fixed-300',
    income: 'bg-income-500/15 text-income-300',
  };

  const dateLabel = (iso: string) => {
    const today = localToday();
    const y = new Date(`${today}T12:00:00`);
    y.setDate(y.getDate() - 1);
    const yesterday = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
    if (iso === today) return L('hoje', 'today');
    if (iso === yesterday) return L('ontem', 'yesterday');
    return new Date(`${iso}T12:00:00`).toLocaleDateString(isPt ? 'pt-BR' : 'en-US', { day: '2-digit', month: 'short' });
  };

  const renderDraft = (m: Extract<Message, { role: 'draft' }>) => {
    const d = m.draft;
    const live = d.status === 'open' || d.status === 'saving';
    const canConfirm = live && !d.missingAmount && d.amount > 0 && !!d.title.trim();
    return (
      <div
        className={`rounded-2xl rounded-tl-sm border p-3 text-sm space-y-2.5 max-w-[92%] ${
          d.status === 'saved' ? 'border-income-500/40 bg-income-500/5' : 'border-ink/10 bg-surface'
        } ${!live && d.status !== 'saved' ? 'opacity-60' : ''}`}
      >
        <p className="text-xs text-slate-400">
          {m.correction ? L('Corrigi. Ficou assim 👇', 'Fixed it. Here it is 👇') : L('Entendi assim 👇', "Here's what I got 👇")}
        </p>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-semibold text-fg truncate">{d.title || L('(sem título)', '(no title)')}</div>
            <div className="text-xs text-slate-400 mt-0.5">
              {d.category} · {dateLabel(d.date)}
            </div>
          </div>
          <div className={`text-base font-bold shrink-0 ${d.missingAmount ? 'text-warn-300' : d.type === 'income' ? 'text-income-300' : 'text-fg'}`}>
            {d.missingAmount ? '?' : `${d.type === 'income' ? '+' : '−'}${M(d.amount)}`}
          </div>
        </div>
        <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full ${typeStyle[d.type]}`}>{typeLabel[d.type]}</span>

        {d.checks.length > 0 && live && (
          <ul className="rounded-lg bg-warn-500/10 border border-warn-500/25 p-2 space-y-1 text-xs text-warn-300">
            {d.checks.map((c) => (
              <li key={c} className="flex gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                <span>{c}</span>
              </li>
            ))}
          </ul>
        )}
        {d.checks.length === 0 && live && !d.missingAmount && (
          <p className="text-xs text-income-300 flex items-center gap-1">
            <Check className="w-3.5 h-3.5" />
            {L('Conferi: valor, data e categoria batem com o que você disse.', 'Checked: amount, date and category match what you said.')}
          </p>
        )}

        {d.status === 'saved' ? (
          <p className="text-xs font-semibold text-income-300 flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> {L('Salvo', 'Saved')}
          </p>
        ) : live ? (
          <>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => confirmDraft(m.id, d)}
                disabled={!canConfirm || d.status === 'saving'}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {d.status === 'saving' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                {L('Está certo, salvar', "That's right, save")}
              </button>
              <button
                type="button"
                onClick={() => editDraft(m.id, d)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-ink/15 hover:bg-ink/5 text-fg text-xs font-semibold cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                {L('Editar', 'Edit')}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              {L('Ou me diga o que corrigir: “foi 45”, “foi ontem”, “é gasto fixo”.', 'Or tell me what to fix: “it was 45”, “yesterday”, “it’s a fixed bill”.')}
            </p>
          </>
        ) : null}
      </div>
    );
  };

  const bars = [0.5, 0.8, 1, 0.8, 0.5];

  return (
    <>
      {/* Botão flutuante com o Mozi */}
      {!isOpen && (
        <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex items-end gap-2 no-print">
          {showBubble && (
            <div className="mozi-bubble relative mb-10 max-w-[200px] rounded-2xl rounded-br-sm bg-surface border border-ink/10 shadow-xl px-3.5 py-2.5 text-sm text-fg">
              <button
                type="button"
                onClick={() => setShowBubble(false)}
                aria-label={L('Fechar balão', 'Dismiss')}
                className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-ink/10 hover:bg-ink/20 text-slate-400 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
              <button type="button" onClick={() => onOpenChange(true)} className="text-left cursor-pointer">
                <span className="font-semibold">{L('Oi! 👋', 'Hi! 👋')}</span> {L('Como posso te ajudar hoje?', 'How can I help you today?')}
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label={L('Falar com o Mozi, seu assistente', 'Talk to Mozi, your assistant')}
            className="rounded-full p-1.5 bg-surface border border-ink/10 shadow-xl hover:scale-105 transition-transform cursor-pointer"
          >
            <MoziMascot size={60} />
          </button>
        </div>
      )}

      {/* Painel do chat */}
      {isOpen && (
        <section
          role="dialog"
          aria-label={L('Mozi, assistente do MoziCash', 'Mozi, MoziCash assistant')}
          className="fixed z-40 inset-0 sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[400px] sm:h-[min(640px,calc(100vh-3rem))] flex flex-col bg-app sm:rounded-2xl border border-ink/10 shadow-2xl overflow-hidden no-print"
        >
          <header className="flex items-center gap-3 px-4 py-3 bg-surface border-b border-ink/10">
            <MoziMascot size={40} talking={busy} waving={false} />
            <div className="flex-1 min-w-0">
              <h2 className="text-sm font-bold text-fg">Mozi</h2>
              <p className="text-xs text-slate-400 truncate">
                {busy
                  ? L('pensando…', 'thinking…')
                  : recording
                    ? L('ouvindo você…', 'listening…')
                    : L('Seu assistente financeiro', 'Your money assistant')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label={L('Fechar', 'Close')}
              className="p-1.5 rounded-lg text-slate-400 hover:text-fg hover:bg-ink/5 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </header>

          <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3" aria-live="polite">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-accent-600 text-white px-3.5 py-2 text-sm whitespace-pre-wrap">
                    {m.voice && <Mic className="inline w-3.5 h-3.5 mr-1 -mt-0.5 opacity-80" />}
                    {m.text}
                  </div>
                </div>
              ) : m.role === 'draft' ? (
                <div key={m.id}>{renderDraft(m)}</div>
              ) : (
                <div key={m.id} className="space-y-2">
                  <div className="max-w-[92%] rounded-2xl rounded-tl-sm bg-surface border border-ink/10 px-3.5 py-2.5 text-sm text-fg space-y-1.5">
                    <p>{m.text}</p>
                    {m.lines?.map((line) => (
                      <p key={line} className="text-xs text-slate-300 leading-relaxed">
                        {line}
                      </p>
                    ))}
                  </div>
                  {m.chips && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.chips.map((c) => (
                        <button
                          key={c.label}
                          type="button"
                          onClick={() => {
                            push({ role: 'user', text: c.label.replace(/^\S+\s/, '') });
                            runAction(c.action);
                          }}
                          className="px-3 py-1.5 rounded-full border border-accent-500/40 text-accent-300 hover:bg-accent-500/10 text-xs font-medium cursor-pointer"
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ),
            )}
            {busy && (
              <div className="flex items-center gap-1.5 px-3.5 py-3 rounded-2xl rounded-tl-sm bg-surface border border-ink/10 w-fit" role="status">
                <span className="sr-only">{L('Mozi está pensando', 'Mozi is thinking')}</span>
                {[0, 1, 2].map((i) => (
                  <span key={i} className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />
                ))}
              </div>
            )}
          </div>

          {/* Compositor */}
          <div className="border-t border-ink/10 bg-surface p-3">
            {recording ? (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={cancelListening}
                  aria-label={L('Cancelar gravação', 'Cancel recording')}
                  className="p-2 rounded-full text-slate-400 hover:text-fg hover:bg-ink/5 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="flex-1 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-danger-500 animate-pulse" />
                  <div className="flex items-center gap-0.5 h-6" aria-hidden="true">
                    {bars.map((b, i) => (
                      <span
                        key={i}
                        className="w-1 rounded-full bg-accent-500 transition-all duration-75"
                        style={{ height: `${Math.max(15, ('webSpeech' in recording ? 0.5 : level) * b * 100)}%` }}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {'webSpeech' in recording
                      ? L('Ouvindo…', 'Listening…')
                      : `0:${String(elapsed).padStart(2, '0')} / 0:${MAX_RECORDING_SECONDS}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={stopListening}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-danger-500 hover:bg-danger-400 text-white text-xs font-semibold cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  {L('Pronto', 'Done')}
                </button>
              </div>
            ) : (
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendText(input);
                }}
              >
                <button
                  type="button"
                  onClick={onOpenReceipt}
                  aria-label={L('Escanear nota fiscal', 'Scan receipt')}
                  title={L('Escanear nota fiscal', 'Scan receipt')}
                  className="p-2.5 rounded-full text-slate-400 hover:text-accent-300 hover:bg-ink/5 cursor-pointer"
                >
                  <ScanLine className="w-5 h-5" />
                </button>
                <textarea
                  ref={inputRef}
                  rows={1}
                  maxLength={500}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendText(input);
                    }
                  }}
                  placeholder={
                    openDraft
                      ? L('Corrija ou confirme…', 'Fix or confirm…')
                      : L('Ex.: almoço 32 reais hoje', 'e.g. lunch 12 dollars today')
                  }
                  aria-label={L('Mensagem para o Mozi', 'Message to Mozi')}
                  className="flex-1 resize-none max-h-28 bg-app border border-ink/10 rounded-2xl px-3.5 py-2.5 text-sm text-fg placeholder-slate-500 focus:outline-none focus:border-accent-500"
                />
                {input.trim() ? (
                  <button
                    type="submit"
                    disabled={busy}
                    aria-label={L('Enviar', 'Send')}
                    className="p-2.5 rounded-full bg-accent-600 hover:bg-accent-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-5 h-5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startListening()}
                    disabled={busy || !canListen}
                    aria-label={L('Falar (gravar áudio)', 'Speak (record audio)')}
                    title={canListen ? L('Toque para falar', 'Tap to speak') : L('Gravação indisponível neste navegador', 'Recording unavailable here')}
                    className="p-2.5 rounded-full bg-accent-600 hover:bg-accent-700 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Mic className="w-5 h-5" />
                  </button>
                )}
              </form>
            )}
          </div>
        </section>
      )}
    </>
  );
};
