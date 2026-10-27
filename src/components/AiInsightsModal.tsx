import React, { useState, useEffect } from 'react';
import { FinancialSummary, Transaction, AiInsight, CurrencyCode, LanguageCode } from '../types/financial.ts';
import { translations, formatCurrency } from '../services/i18n.ts';
import { AiService } from '../services/aiService.ts';
import { Sparkles, RefreshCw, TrendingDown, CheckCircle, AlertTriangle, Lightbulb } from 'lucide-react';

interface AiInsightsModalProps {
  summary: FinancialSummary;
  transactions: Transaction[];
  currency: CurrencyCode;
  lang: LanguageCode;
}

export const AiInsightsModal: React.FC<AiInsightsModalProps> = ({
  summary,
  transactions,
  currency,
  lang,
}) => {
  const t = translations[lang];
  const isPt = lang === 'pt';

  const [insights, setInsights] = useState<AiInsight[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchInsights = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await AiService.getSavingsInsights(summary, transactions, lang);
      setInsights(data);
    } catch (err: any) {
      setError(isPt ? 'Não foi possível carregar os insights no momento.' : 'Unable to load insights.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchInsights();
  }, [summary.total_expenses, lang]);

  const totalPotentialSavings = insights.reduce((acc, curr) => acc + (curr.potential_savings || 0), 0);

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-400" />;
      case 'opportunity':
        return <TrendingDown className="w-4 h-4 text-cyan-400" />;
      case 'achievement':
        return <CheckCircle className="w-4 h-4 text-emerald-400" />;
      default:
        return <Lightbulb className="w-4 h-4 text-blue-400" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* Potential Savings Banner */}
      <div className="rounded-xl border border-cyan-500/30 bg-gradient-to-r from-cyan-950/40 via-[#121624] to-[#0d101a] p-4 sm:p-5 shadow-lg shadow-cyan-950/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5 mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            {t.potentialMonthlySavings}
          </span>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-white tabular-nums">
            {formatCurrency(totalPotentialSavings, currency, lang)}
            <span className="text-xs text-slate-400 font-sans font-normal ml-2">
              /{isPt ? 'mês estimativa' : 'mo estimated'}
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-1">
            {isPt
              ? 'Aplicando as recomendações abaixo de otimização de custos e renegociação.'
              : 'By implementing cost optimization and spending habit adjustments below.'}
          </p>
        </div>

        <button
          onClick={fetchInsights}
          disabled={isLoading}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>{t.generateNewInsights}</span>
        </button>
      </div>

      {/* Insights List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {isLoading && insights.length === 0 ? (
          <div className="col-span-2 text-center py-12 text-slate-400 text-xs flex flex-col items-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-cyan-400" />
            <span>{isPt ? 'Analisando hábitos de consumo com inteligência artificial...' : 'Analyzing spending habits with AI...'}</span>
          </div>
        ) : error ? (
          <div className="col-span-2 text-center py-8 text-rose-400 text-xs">
            {error}
          </div>
        ) : (
          insights.map((insight) => (
            <div
              key={insight.id}
              className="rounded-xl border border-white/10 bg-[#12141c] p-4 sm:p-5 flex flex-col justify-between hover:border-white/20 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    {getTypeIcon(insight.type)}
                    <span>{insight.title}</span>
                  </span>
                  {insight.potential_savings > 0 && (
                    <span className="text-[11px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                      +{formatCurrency(insight.potential_savings, currency, lang)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {insight.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-white/5 flex items-center gap-2 text-xs text-cyan-300 font-medium">
                <span className="text-slate-500">{isPt ? 'Ação recomendada:' : 'Action:'}</span>
                <span>{insight.action}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
