export type TransactionType = 'income' | 'fixed' | 'variable';

export type TransactionCategory =
  | 'Salário'
  | 'Freelance'
  | 'Investimentos'
  | 'Moradia'
  | 'Contas'
  | 'Alimentação'
  | 'Transporte'
  | 'Saúde'
  | 'Educação'
  | 'Lazer'
  | 'Assinaturas'
  | 'Compras'
  | 'Outros';

export interface Transaction {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  description?: string;
  amount: number;
  category: string;
  type: TransactionType;
  created_at?: string;
  updated_at?: string;
}

export interface BudgetLimit {
  category: string;
  limit_amount: number;
  updated_at?: string;
}

export interface BudgetAlert {
  category: string;
  spent: number;
  limit: number;
  percentage: number;
  exceeded: boolean;
  remaining: number;
}

export interface FinancialSummary {
  total_income: number;
  total_fixed: number;
  total_variable: number;
  total_expenses: number;
  net_balance: number;
  savings_rate: number;
  transaction_count: number;
  category_breakdown: Record<string, number>;
  budget_alerts: BudgetAlert[];
}

export interface AiInsight {
  id: string;
  type: 'warning' | 'tip' | 'achievement' | 'opportunity';
  title: string;
  description: string;
  potential_savings: number;
  action: string;
}

export type CurrencyCode = 'BRL' | 'USD' | 'EUR' | 'GBP';
export type LanguageCode = 'pt' | 'en';
