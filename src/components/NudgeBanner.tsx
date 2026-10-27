import React, { useState, useEffect } from 'react';
import { Mic, MessageSquare, ArrowRight, Sparkles } from 'lucide-react';
import { LanguageCode } from '../types/financial.ts';

interface NudgeBannerProps {
  onOpenVoice: () => void;
  onOpenChat: () => void;
  lang: LanguageCode;
}

export const NudgeBanner: React.FC<NudgeBannerProps> = ({ onOpenVoice, onOpenChat, lang }) => {
  const isPt = lang === 'pt';

  const nudges = isPt
    ? [
        {
          tag: 'Hábito Diário',
          text: 'Almoçou ou tomou um café hoje? Registre em 5 segundos por comando de voz antes que esqueça!',
          actionText: 'Ditar por Voz',
        },
        {
          tag: 'Controle de Variáveis',
          text: 'Fez uma corrida por aplicativo ou abasteceu? Registrar despesas variáveis no ato reduz despesas por impulso em até 30%.',
          actionText: 'Digitar no Chat',
        },
        {
          tag: 'Precisão Financeira',
          text: 'Tem um comprovante ou pix recente? Fale ou escreva naturalmente para nossa IA preencher o lançamento.',
          actionText: 'Entrada Rápida',
        },
      ]
    : [
        {
          tag: 'Daily Habit',
          text: 'Had lunch or coffee today? Log it in 5 seconds via voice command before you forget!',
          actionText: 'Dictate by Voice',
        },
        {
          tag: 'Expense Control',
          text: 'Took an Uber or refueled? Logging variable expenses on the go reduces impulse spending by up to 30%.',
          actionText: 'Type in Chat',
        },
        {
          tag: 'Smart Precision',
          text: 'Made a recent card payment or bill transfer? Speak or type naturally for our AI to extract the entry.',
          actionText: 'Quick Entry',
        },
      ];

  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % nudges.length);
    }, 9000);
    return () => clearInterval(timer);
  }, [nudges.length]);

  const activeNudge = nudges[currentIndex];

  return (
    <div className="relative overflow-hidden rounded-xl border border-cyan-500/30 bg-gradient-to-r from-cyan-950/40 via-[#121624] to-[#0d101a] p-4 sm:p-5 shadow-lg shadow-cyan-950/20">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 shrink-0 mt-0.5">
            <Sparkles className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                {activeNudge.tag}
              </span>
              <span className="text-xs text-slate-500">·</span>
              <span className="text-xs text-slate-400">
                {isPt ? 'Instigação a Lançamentos' : 'Input Nudge'}
              </span>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed font-medium">
              {activeNudge.text}
            </p>
          </div>
        </div>

        {/* Quick Trigger Buttons */}
        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 pt-2 sm:pt-0">
          <button
            onClick={onOpenVoice}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition-all cursor-pointer hover:scale-105 active:scale-95"
            title={isPt ? 'Gravar áudio' : 'Record voice'}
          >
            <Mic className="w-3.5 h-3.5 text-cyan-400" />
            <span>{isPt ? 'Voz' : 'Voice'}</span>
          </button>

          <button
            onClick={onOpenChat}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer hover:scale-105 active:scale-95"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{isPt ? 'Chat' : 'Chat'}</span>
            <ArrowRight className="w-3 h-3 ml-0.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
