export type TransactionType = 'income' | 'fixed' | 'variable';
export type RecurringType = 'income' | 'fixed';
export type CurrencyCode = 'BRL' | 'USD' | 'EUR' | 'GBP';
export type LanguageCode = 'pt' | 'en';
export type ThemeMode = 'dark' | 'light';
export type BudgetStatus = 'ok' | 'warning' | 'exceeded';

export interface Transaction {
  id: string;
  type: TransactionType;
  title: string;
  date: string; // AAAA-MM-DD
  description: string;
  amount: number;
  category: string;
  paid: boolean;
  recurring_id: string | null;
  receipt_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface TransactionInput {
  type: TransactionType;
  title: string;
  date: string;
  description: string;
  amount: number;
  category: string;
  paid?: boolean;
  make_recurring?: boolean;
}

export interface RecurringItem {
  id: string;
  type: RecurringType;
  title: string;
  description: string;
  amount: number;
  category: string;
  day_of_month: number;
  active: boolean;
}

export type RecurringInput = Omit<RecurringItem, 'id'>;

export interface BudgetAlert {
  category: string;
  spent: number;
  limit: number;
  percentage: number;
  status: BudgetStatus;
  remaining: number;
  excess: number;
}

export interface FinancialSummary {
  month: string;
  total_income: number;
  total_fixed: number;
  total_fixed_paid: number;
  total_fixed_pending: number;
  total_variable: number;
  total_expenses: number;
  net_balance: number;
  free_cash: number;
  savings_rate: number | null;
  transaction_count: number;
  days_in_month: number;
  elapsed_days: number;
  daily_variable_average: number;
  projected_variable: number;
  projected_balance: number;
  category_breakdown: Record<string, number>;
  budget_alerts: BudgetAlert[];
  total_budget: BudgetAlert | null;
  daily: { income: number[]; expense: number[] };
}

export interface SaveResult {
  transaction: Transaction;
  recurring: RecurringItem | null;
  budget_alert: (Omit<BudgetAlert, 'remaining'>) | null;
}

export interface AiInsight {
  id: string;
  type: 'warning' | 'tip' | 'achievement' | 'opportunity';
  title: string;
  description: string;
  action: string;
  potential_savings: number;
  source: 'ia' | 'regras';
}

export interface InsightsResponse {
  insights: AiInsight[];
  total_potential_savings: number;
  source: 'ia' | 'regras';
}

export interface ParsedEntry {
  title: string;
  date: string;
  description: string;
  amount: number | null;
  category: string;
  type: TransactionType;
  missing: string[];
}

/** Rascunho em revisão no chat, enviado de volta para aplicar correções ("na verdade foi 45"). */
export interface DraftContext {
  type: TransactionType;
  title: string;
  date: string;
  amount: number | null;
  category: string;
}

export interface ParseResult {
  data: ParsedEntry;
  source: 'ia' | 'regras';
  /** Conferência automática: pontos que o usuário deve confirmar antes de salvar. */
  checks: string[];
  /** A mensagem corrigiu o rascunho anterior em vez de criar um novo lançamento. */
  correction: boolean;
  transcript?: string;
}

export interface ReceiptItem {
  description: string;
  quantity: number | null;
  amount: number;
  category: string;
}

export interface CategoryTotal {
  category: string;
  amount: number;
  items: number;
}

/** Rascunho devolvido pela leitura da foto, para o usuário revisar antes de salvar. */
export interface ReceiptDraft {
  store_name: string | null;
  date: string;
  items: ReceiptItem[];
  items_total: number;
  discount: number;
  total: number;
  printed_total: number | null;
  by_category: CategoryTotal[];
  warnings: ('total_mismatch' | 'date_missing')[];
}

export interface ReceiptInput {
  store_name: string | null;
  date: string;
  discount: number;
  printed_total: number | null;
  items: ReceiptItem[];
}

export interface Receipt {
  id: string;
  store_name: string | null;
  purchase_date: string;
  total_amount: number;
  discount: number;
  printed_total: number | null;
  item_count: number;
  created_at: string;
  items: (ReceiptItem & { id: string; position: number })[];
}

export interface ReceiptSaveResult {
  receipt: Omit<Receipt, 'items'>;
  transactions: Transaction[];
  budget_alert: SaveResult['budget_alert'];
}

export interface Meta {
  categories: Record<TransactionType, string[]>;
  total_budget_key: string;
  ai_enabled: boolean;
}

export interface UserSettings {
  currency: CurrencyCode;
  lang: LanguageCode;
  theme: ThemeMode;
}

export const EMPTY_SUMMARY: FinancialSummary = {
  month: '',
  total_income: 0,
  total_fixed: 0,
  total_fixed_paid: 0,
  total_fixed_pending: 0,
  total_variable: 0,
  total_expenses: 0,
  net_balance: 0,
  free_cash: 0,
  savings_rate: null,
  transaction_count: 0,
  days_in_month: 30,
  elapsed_days: 0,
  daily_variable_average: 0,
  projected_variable: 0,
  projected_balance: 0,
  category_breakdown: {},
  budget_alerts: [],
  total_budget: null,
  daily: { income: [], expense: [] },
};
