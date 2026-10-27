export type TransactionType = 'receita' | 'fixo' | 'variavel';

export interface Transaction {
  id: string;
  tipo: TransactionType;
  titulo: string;
  data: string; // YYYY-MM-DD
  descricao: string;
  valor: number;
  categoria: string;
  pago?: boolean;
}

export interface BudgetLimit {
  categoria: string;
  limiteMensal: number;
}

export type CurrencyCode = 'BRL' | 'USD' | 'EUR' | 'GBP';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  locale: string;
  name: string;
}

export const SUPPORTED_CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  BRL: { code: 'BRL', symbol: 'R$', locale: 'pt-BR', name: 'Real Brasileiro (R$)' },
  USD: { code: 'USD', symbol: 'US$', locale: 'en-US', name: 'Dólar Americano ($)' },
  EUR: { code: 'EUR', symbol: '€', locale: 'de-DE', name: 'Euro (€)' },
  GBP: { code: 'GBP', symbol: '£', locale: 'en-GB', name: 'Libra Esterlina (£)' },
};

export const DEFAULT_CATEGORIES = {
  receita: ['Salário', 'Freelance', 'Rendimentos', 'Investimentos', 'Outros Ganhos'],
  fixo: ['Moradia & Aluguel', 'Contas de Consumo', 'Internet & Telefonia', 'Educação', 'Saúde & Convênio', 'Assinaturas & Serviços', 'Transporte Fixo'],
  variavel: ['Alimentação & Restaurantes', 'Supermercado', 'Transporte & Combustível', 'Lazer & Entretenimento', 'Compras Pessoais', 'Farmácia & Cuidados', 'Imprevistos', 'Outros Gastos'],
};

export interface SavingsOpportunity {
  title: string;
  category: string;
  currentSpent: number;
  suggestedTarget: number;
  potentialMonthlySaving: number;
  recommendation: string;
}

export interface BudgetAlert {
  category: string;
  status: 'ok' | 'warning' | 'exceeded';
  message: string;
  percentSpent?: number;
  spent?: number;
  limit?: number;
}

export interface AIInsightsData {
  summary: string;
  savingsOpportunities: SavingsOpportunity[];
  budgetAlerts: BudgetAlert[];
  financialHealthScore: number;
  nextSteps: string[];
}
