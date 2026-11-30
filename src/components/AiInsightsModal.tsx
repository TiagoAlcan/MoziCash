import React from 'react';
import type { AiInsight, CurrencyCode, FinancialSummary, InsightsResponse, LanguageCode } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';
import { impactLines, lifeImpact } from '../utils/savingsPlan.ts';
import { AlertTriangle, CalendarRange, CheckCircle, Lightbulb, PiggyBank, RefreshCw, ShieldCheck, Sprout, TrendingUp } from 'lucide-react';

interface AiInsightsModalProps {
  insights: InsightsResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  summary: FinancialSummary;
  currency: CurrencyCode;
  lang: LanguageCode;
}

/** Aba "Onde economizar": um plano em linguagem simples, do impacto na vida ao passo a passo. */
export const AiInsightsModal: React.FC<AiInsightsModalProps> = ({ insights, loading, error, onRefresh, summary, currency, lang }) => {
  const isPt = lang === 'pt';
  const L = (pt: string, en: string) => (isPt ? pt : en);
  const M = (v: number) => formatCurrency(v, currency, lang);

  if (!insights) {
    return (
      <div className="rounded-xl border border-ink/10 bg-surface p-10 text-center text-sm text-slate-400 flex flex-col items-center gap-3" role="status">
        {error ? (
          <>
            <span className="text-danger-300">{error}</span>
            <button onClick={onRefresh} className="text-accent-400 underline cursor-pointer">
              {L('Tentar de novo', 'Try again')}
            </button>
          </>
        ) : (
          <>
            <RefreshCw className="w-6 h-6 animate-spin text-accent-400" />
            {L('Analisando seus gastos para montar o seu plano…', 'Analyzing your spending to build your plan…')}
          </>
        )}
      </div>
    );
  }

  const impact = lifeImpact(summary, insights);
  const lines = impactLines(impact, currency, lang);
  const top = impact.topActions;
  const topIds = new Set(top.map((i) => i.id));
  const others = insights.insights.filter((i) => i.type !== 'achievement' && !topIds.has(i.id));
  const lineIcons = [PiggyBank, ShieldCheck, TrendingUp];

  const typeIcon = (type: AiInsight['type']) =>
    type === 'warning' ? (
      <AlertTriangle className="w-4 h-4 text-warn-400" />
    ) : type === 'achievement' ? (
      <CheckCircle className="w-4 h-4 text-income-400" />
    ) : (
      <Lightbulb className="w-4 h-4 text-accent-400" />
    );

  return (
    <div className="space-y-6">
      {/* 1. O que muda na sua vida */}
      <section className="rounded-2xl border border-accent-500/30 bg-accent-950/60 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-accent-400 flex items-center gap-1.5 mb-1.5">
              <Sprout className="w-4 h-4" />
              {L('Seu plano para sobrar mais dinheiro', 'Your plan to keep more money')}
            </span>
            {impact.monthly > 0 ? (
              <>
                <h2 className="text-2xl sm:text-3xl font-bold text-fg">
                  {L('+', '+')}
                  {M(impact.monthly)}
                  <span className="text-sm font-normal text-slate-400 ml-1.5">{L('por mês', 'a month')}</span>
                </h2>
                <p className="text-sm text-slate-300 mt-1">
                  {L(
                    `Seguindo os passos abaixo, são ${M(impact.yearly)} a mais no seu bolso em 12 meses.`,
                    `Following the steps below, that's ${M(impact.yearly)} more in your pocket over 12 months.`,
                  )}
                </p>
              </>
            ) : (
              <>
                <h2 className="text-xl font-bold text-fg">{L('Seu mês está equilibrado', 'Your month looks balanced')}</h2>
                <p className="text-sm text-slate-300 mt-1">
                  {L(
                    'Não encontramos um corte claro agora. Veja abaixo como manter o ritmo.',
                    "We didn't find a clear cut right now. See below how to keep it up.",
                  )}
                </p>
              </>
            )}
          </div>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-accent-500/40 text-accent-300 hover:bg-accent-500/10 text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {L('Atualizar análise', 'Refresh analysis')}
          </button>
        </div>

        {lines.length > 0 && (
          <div className="mt-5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-2">
              {L('O que isso muda na sua vida', 'What this changes for you')}
            </h3>
            <ul className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {lines.map((line, i) => {
                const Icon = lineIcons[i] ?? PiggyBank;
                return (
                  <li key={line} className="flex gap-2.5 rounded-xl bg-surface/70 border border-ink/5 p-3 text-sm text-fg">
                    <Icon className="w-5 h-5 text-accent-400 shrink-0" />
                    <span>{line}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* 2. Passo a passo */}
      {top.length > 0 && (
        <section>
          <h3 className="text-lg font-bold text-fg mb-3">{L('Comece por aqui', 'Start here')}</h3>
          <ol className="space-y-3">
            {top.map((insight, n) => (
              <li key={insight.id} className="rounded-xl border border-ink/10 bg-surface p-4 sm:p-5 flex gap-4">
                <span className="w-8 h-8 rounded-full bg-accent-600 text-white text-sm font-bold flex items-center justify-center shrink-0">
                  {n + 1}
                </span>
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-fg flex items-center gap-1.5">
                      {typeIcon(insight.type)}
                      {insight.title}
                    </span>
                    {insight.potential_savings > 0 && (
                      <span className="text-xs font-bold text-income-300 bg-income-500/10 px-2 py-1 rounded border border-income-500/20 flex items-center gap-1">
                        <CalendarRange className="w-3.5 h-3.5" />+{M(insight.potential_savings)}/{L('mês', 'mo')} · {M(insight.potential_savings * 12)}/
                        {L('ano', 'yr')}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-300">
                    <span className="font-semibold text-slate-400">{L('Por quê: ', 'Why: ')}</span>
                    {insight.description}
                  </p>
                  <p className="text-sm text-accent-300">
                    <span className="font-semibold">{L('O que fazer: ', 'What to do: ')}</span>
                    {insight.action}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* 3. Outras observações e conquistas */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {others.length > 0 && (
          <section className="rounded-xl border border-ink/10 bg-surface p-4 sm:p-5">
            <h3 className="text-sm font-bold text-fg mb-3">{L('Também vale ficar de olho', 'Also worth watching')}</h3>
            <ul className="space-y-3">
              {others.map((i) => (
                <li key={i.id} className="text-sm">
                  <span className="font-semibold text-fg flex items-center gap-1.5">
                    {typeIcon(i.type)}
                    {i.title}
                  </span>
                  <p className="text-slate-400 mt-0.5">{i.description}</p>
                  <p className="text-accent-300 mt-0.5">→ {i.action}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
        {impact.achievements.length > 0 && (
          <section className="rounded-xl border border-income-500/25 bg-income-500/5 p-4 sm:p-5">
            <h3 className="text-sm font-bold text-fg mb-3">{L('O que você já faz bem 👏', "What you're already doing well 👏")}</h3>
            <ul className="space-y-3">
              {impact.achievements.map((i) => (
                <li key={i.id} className="text-sm">
                  <span className="font-semibold text-fg flex items-center gap-1.5">
                    {typeIcon(i.type)}
                    {i.title}
                  </span>
                  <p className="text-slate-400 mt-0.5">{i.description}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <p className="text-xs text-slate-500">
        {insights.source === 'ia'
          ? L('Análise feita com IA (Gemini) a partir dos seus números do mês selecionado. Estimativas, não garantias.', 'AI analysis (Gemini) of the selected month. Estimates, not guarantees.')
          : L('Análise feita pelas regras do MoziCash a partir do mês selecionado. Estimativas, não garantias.', 'MoziCash rules analysis of the selected month. Estimates, not guarantees.')}
      </p>
    </div>
  );
};
