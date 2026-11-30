import type { AiInsight, CurrencyCode, FinancialSummary, InsightsResponse, LanguageCode } from '../types/financial.ts';
import { formatCurrency } from '../services/i18n.ts';

/**
 * Traduz "economia potencial por mês" em impacto concreto na vida financeira:
 * quanto sobra no ano, quantos meses de reserva de emergência isso forma e
 * quanto a taxa de poupança sobe.
 */
export interface LifeImpact {
  monthly: number;
  yearly: number;
  /** Meses de despesas que a economia de 12 meses cobre (reserva de emergência). */
  emergencyMonths: number | null;
  currentRate: number | null;
  newRate: number | null;
  /** Ações prioritárias (com economia > 0 primeiro, depois alertas). */
  topActions: AiInsight[];
  achievements: AiInsight[];
}

const PRIORITY: Record<AiInsight['type'], number> = { warning: 0, opportunity: 1, tip: 2, achievement: 3 };

export function lifeImpact(summary: FinancialSummary, insights: InsightsResponse | null): LifeImpact {
  const list = insights?.insights ?? [];
  const monthly = Math.max(0, insights?.total_potential_savings ?? 0);
  const yearly = monthly * 12;
  const expenses = summary.total_expenses;
  const income = summary.total_income;
  const topActions = list
    .filter((i) => i.type !== 'achievement')
    .sort((a, b) => b.potential_savings - a.potential_savings || PRIORITY[a.type] - PRIORITY[b.type])
    .slice(0, 3);
  return {
    monthly,
    yearly,
    emergencyMonths: expenses > 0 && yearly > 0 ? yearly / expenses : null,
    currentRate: summary.savings_rate,
    newRate: income > 0 ? Math.min(100, ((summary.net_balance + monthly) / income) * 100) : null,
    topActions,
    achievements: list.filter((i) => i.type === 'achievement'),
  };
}

const pct = (v: number, isPt: boolean) => `${v.toFixed(0)}%`.replace('.', isPt ? ',' : '.');
const months = (v: number, isPt: boolean) => {
  const n = v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
  const s = n.toLocaleString(isPt ? 'pt-BR' : 'en-US');
  return isPt ? `${s} ${n === 1 ? 'mês' : 'meses'}` : `${s} month${n === 1 ? '' : 's'}`;
};

/** Frases curtas de "o que muda na sua vida", na ordem em que aparecem na tela. */
export function impactLines(impact: LifeImpact, currency: CurrencyCode, lang: LanguageCode): string[] {
  const isPt = lang === 'pt';
  const M = (v: number) => formatCurrency(v, currency, lang);
  if (impact.monthly <= 0) return [];
  const lines = [
    isPt
      ? `Sobram ${M(impact.monthly)} a mais por mês — ${M(impact.yearly)} em 12 meses.`
      : `${M(impact.monthly)} more left over each month — ${M(impact.yearly)} in 12 months.`,
  ];
  if (impact.emergencyMonths !== null) {
    lines.push(
      isPt
        ? `Em um ano, isso vira uma reserva de emergência de ${months(impact.emergencyMonths, isPt)} das suas despesas atuais.`
        : `In a year, that builds an emergency fund covering ${months(impact.emergencyMonths, isPt)} of your current expenses.`,
    );
  }
  if (impact.newRate !== null && impact.currentRate !== null && impact.newRate > impact.currentRate + 0.5) {
    lines.push(
      isPt
        ? `Sua taxa de poupança sobe de ${pct(impact.currentRate, isPt)} para ${pct(impact.newRate, isPt)} da renda${impact.newRate >= 20 && impact.currentRate < 20 ? ' — acima da meta de 20%' : ''}.`
        : `Your savings rate rises from ${pct(impact.currentRate, isPt)} to ${pct(impact.newRate, isPt)} of income${impact.newRate >= 20 && impact.currentRate < 20 ? ' — above the 20% goal' : ''}.`,
    );
  }
  return lines;
}
