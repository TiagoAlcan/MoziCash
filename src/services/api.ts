import { supabase } from '../lib/supabase.ts';
import { localToday } from '../utils/dates.ts';
import type {
  CurrencyCode,
  DraftContext,
  FinancialSummary,
  InsightsResponse,
  LanguageCode,
  Meta,
  ParseResult,
  Receipt,
  ReceiptDraft,
  ReceiptInput,
  ReceiptSaveResult,
  RecurringInput,
  RecurringItem,
  SaveResult,
  Transaction,
  TransactionInput,
  UserSettings,
} from '../types/financial.ts';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(await authHeaders()) };
  if (init.json !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
    });
  } catch {
    throw new ApiError(0, 'Não foi possível conectar ao servidor. Verifique se o backend está rodando.');
  }

  if (res.status === 401) {
    await supabase.auth.signOut();
  }
  if (!res.ok) {
    let message = `Erro ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body.detail === 'string') message = body.detail;
    } catch {
      /* resposta sem JSON */
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

async function download(path: string, filename: string): Promise<void> {
  const res = await fetch(path, { headers: await authHeaders() });
  if (!res.ok) throw new ApiError(res.status, 'Não foi possível gerar o arquivo.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const q = (params: Record<string, string>) => new URLSearchParams(params).toString();

export const api = {
  meta: () => request<Meta>('/api/meta'),
  getSettings: () => request<UserSettings>('/api/settings'),
  saveSettings: (s: UserSettings) => request<UserSettings>('/api/settings', { method: 'PUT', json: s }),

  listTransactions: (month: string) => request<Transaction[]>(`/api/transactions?${q({ month })}`),
  createTransaction: (tx: TransactionInput) => request<SaveResult>('/api/transactions', { method: 'POST', json: tx }),
  updateTransaction: (id: string, tx: TransactionInput) =>
    request<SaveResult>(`/api/transactions/${id}`, { method: 'PUT', json: tx }),
  setPaid: (id: string, paid: boolean) =>
    request<Transaction>(`/api/transactions/${id}/paid`, { method: 'PATCH', json: { paid } }),
  deleteTransaction: (id: string) => request<void>(`/api/transactions/${id}`, { method: 'DELETE' }),

  summary: (month: string) => request<FinancialSummary>(`/api/summary?${q({ month, today: localToday() })}`),

  listBudgets: () => request<Record<string, number>>('/api/budgets'),
  setBudget: (category: string, limit_amount: number) =>
    request('/api/budgets', { method: 'PUT', json: { category, limit_amount } }),
  deleteBudget: (category: string) =>
    request<void>(`/api/budgets/${encodeURIComponent(category)}`, { method: 'DELETE' }),

  listRecurring: () => request<RecurringItem[]>('/api/recurring'),
  createRecurring: (item: RecurringInput) => request<RecurringItem>('/api/recurring', { method: 'POST', json: item }),
  updateRecurring: (id: string, item: RecurringInput) =>
    request<RecurringItem>(`/api/recurring/${id}`, { method: 'PUT', json: item }),
  deleteRecurring: (id: string) => request<void>(`/api/recurring/${id}`, { method: 'DELETE' }),
  pendingRecurring: (month: string) => request<RecurringItem[]>(`/api/recurring/pending?${q({ month })}`),
  confirmRecurring: (month: string, items: { id: string; amount?: number }[] = []) =>
    request<{ created: Transaction[]; skipped: string[] }>('/api/recurring/confirm', {
      method: 'POST',
      json: { month, items },
    }),

  parseEntry: (text: string, lang: LanguageCode, previous?: DraftContext | null) =>
    request<ParseResult>('/api/assistant/parse', {
      method: 'POST',
      json: { text, lang, today: localToday(), previous: previous ?? undefined },
    }),
  parseVoice: (audio: string, lang: LanguageCode, previous?: DraftContext | null) =>
    request<ParseResult>('/api/assistant/voice', {
      method: 'POST',
      json: { audio, mime_type: 'audio/wav', lang, today: localToday(), previous: previous ?? undefined },
    }),
  scanReceipt: (image: string, mime_type: string, lang: LanguageCode) =>
    request<{ data: ReceiptDraft; source: 'ia' }>('/api/receipts/scan', {
      method: 'POST',
      json: { image, mime_type, lang, today: localToday() },
    }),
  saveReceipt: (receipt: ReceiptInput) =>
    request<ReceiptSaveResult>('/api/receipts', { method: 'POST', json: receipt }),
  getReceipt: (id: string) => request<Receipt>(`/api/receipts/${id}`),
  deleteReceipt: (id: string) => request<void>(`/api/receipts/${id}`, { method: 'DELETE' }),

  insights: (month: string, lang: LanguageCode, currency: CurrencyCode) =>
    request<InsightsResponse>(`/api/insights?${q({ month, lang, currency, today: localToday() })}`),

  exportCSV: (month: string, lang: LanguageCode) =>
    download(`/api/export/csv?${q({ month, lang })}`, `mozicash_${month}.csv`),
  exportPDF: (month: string, lang: LanguageCode, currency: CurrencyCode) =>
    download(`/api/export/pdf?${q({ month, lang, currency, today: localToday() })}`, `mozicash_${month}.pdf`),
};
