import React from 'react';
import { Mic, MessageSquare } from 'lucide-react';
import type { LanguageCode } from '../types/financial.ts';

interface NudgeBannerProps {
  onOpenVoice: () => void;
  onOpenChat: () => void;
  lang: LanguageCode;
}

/** Atalho fixo para registrar um gasto por voz ou chat, no momento da compra. */
export const NudgeBanner: React.FC<NudgeBannerProps> = ({ onOpenVoice, onOpenChat, lang }) => {
  const isPt = lang === 'pt';

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-sunken px-4 py-3 sm:px-5">
      <p className="text-sm text-slate-300">
        <span className="font-semibold text-fg">{isPt ? 'Gastou agora?' : 'Just spent something?'}</span>{' '}
        {isPt ? 'Diga ou escreva do seu jeito, como “almoço 32 reais”.' : 'Say or type it your way, like “lunch 12 dollars”.'}
      </p>
      <div className="flex gap-2 shrink-0">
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
      </div>
    </div>
  );
};
