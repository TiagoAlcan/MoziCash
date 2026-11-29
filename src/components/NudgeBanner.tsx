import React from 'react';
import { Mic, MessageSquare, ScanLine } from 'lucide-react';
import type { LanguageCode } from '../types/financial.ts';

interface NudgeBannerProps {
  onOpenVoice: () => void;
  onOpenChat: () => void;
  onOpenReceipt: () => void;
  lang: LanguageCode;
}

/** Atalho fixo para registrar um gasto por voz, chat ou foto da nota, no momento da compra. */
export const NudgeBanner: React.FC<NudgeBannerProps> = ({ onOpenVoice, onOpenChat, onOpenReceipt, lang }) => {
  const isPt = lang === 'pt';

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-sunken px-4 py-3 sm:px-5">
      <p className="text-sm text-slate-300">
        <span className="font-semibold text-fg">{isPt ? 'Gastou agora?' : 'Just spent something?'}</span>{' '}
        {isPt
          ? 'Diga ou escreva do seu jeito, como “almoço 32 reais”, ou fotografe a nota fiscal.'
          : 'Say or type it your way, like “lunch 12 dollars”, or snap the receipt.'}
      </p>
      <div className="flex flex-wrap sm:flex-nowrap gap-2 shrink-0">
        <button
          onClick={onOpenVoice}
          className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-sm font-semibold cursor-pointer"
        >
          <Mic className="w-4 h-4" />
          {isPt ? 'Falar' : 'Speak'}
        </button>
        <button
          onClick={onOpenChat}
          className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-ink/15 hover:bg-ink/5 text-fg text-sm font-semibold cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          {isPt ? 'Escrever' : 'Type'}
        </button>
        <button
          onClick={onOpenReceipt}
          className="basis-full sm:basis-auto flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg whitespace-nowrap border border-accent-500/50 text-accent-300 hover:bg-accent-500/10 text-sm font-semibold cursor-pointer"
        >
          <ScanLine className="w-4 h-4" />
          {isPt ? 'Nota fiscal' : 'Receipt'}
        </button>
      </div>
    </div>
  );
};
