import { Transaction, BudgetAlert, FinancialSummary } from '../types/financial.ts';

const LOCAL_STORAGE_KEY = 'mozicash_transactions_v1';
const LOCAL_STORAGE_BUDGETS_KEY = 'mozicash_budgets_v1';

export class StorageService {
  private static isBackendAvailable: boolean | null = null;

  static async checkBackend(): Promise<boolean> {
    try {
      const res = await fetch('/api/py/health', { signal: AbortSignal.timeout(2500) });
      const ok = res.ok;
      this.isBackendAvailable = ok;
      return ok;
    } catch {
      this.isBackendAvailable = false;
      return false;
    }
  }

  // --- Transactions ---

  static async getTransactions(month?: string): Promise<Transaction[]> {
    try {
      const url = month ? `/api/py/transactions?month=${month}` : '/api/py/transactions';
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data: Transaction[] = await res.json();
        // Sincronizar cache local se busca completa
        if (!month) {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
        }
        return data;
      }
    } catch (err) {
      console.warn('[StorageService] Falha ao conectar ao backend Python, lendo LocalStorage:', err);
    }

    // Fallback LocalStorage
    const local = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!local) {
      // Se estiver vazio, inicializar dados demonstrativos
      return this.seedDefaultData();
    }

    try {
      const parsed: Transaction[] = JSON.parse(local);
      if (month) {
        return parsed.filter((t) => t.date.startsWith(month));
      }
      return parsed;
    } catch {
      return [];
    }
  }

  static async saveTransaction(tx: Omit<Transaction, 'id'> & { id?: string }): Promise<Transaction> {
    const fullTx: Transaction = {
      ...tx,
      id: tx.id || `tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // 1. Tentar salvar no backend Python (SQLite)
    try {
      const res = await fetch('/api/py/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fullTx),
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const saved: Transaction = await res.json();
        this.updateLocalCache(saved);
        return saved;
      }
    } catch (err) {
      console.warn('[StorageService] Falha ao salvar no backend Python, salvando no LocalStorage:', err);
    }

    // 2. Salvar no LocalStorage
    this.updateLocalCache(fullTx);
    return fullTx;
  }

  static async deleteTransaction(id: string): Promise<boolean> {
    try {
      await fetch(`/api/py/transactions/${id}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(3000),
      });
    } catch (err) {
      console.warn('[StorageService] Falha na exclusão remota:', err);
    }

    // Atualizar LocalStorage
    const local = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (local) {
      try {
        const list: Transaction[] = JSON.parse(local);
        const filtered = list.filter((t) => t.id !== id);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered));
      } catch {}
    }
    return true;
  }

  // --- Budgets ---

  static async getBudgets(): Promise<Record<string, number>> {
    try {
      const res = await fetch('/api/py/budgets', { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = await res.json();
        localStorage.setItem(LOCAL_STORAGE_BUDGETS_KEY, JSON.stringify(data));
        return data;
      }
    } catch (err) {
      console.warn('[StorageService] Falha ao ler orçamentos remotos, usando cache local:', err);
    }

    const local = localStorage.getItem(LOCAL_STORAGE_BUDGETS_KEY);
    if (local) {
      try {
        return JSON.parse(local);
      } catch {}
    }

    const defaultBudgets: Record<string, number> = {
      Alimentação: 1200.0,
      Transporte: 450.0,
      Lazer: 400.0,
      Saúde: 300.0,
      Educação: 250.0,
      Moradia: 2500.0,
    };
    localStorage.setItem(LOCAL_STORAGE_BUDGETS_KEY, JSON.stringify(defaultBudgets));
    return defaultBudgets;
  }

  static async setBudget(category: string, limit_amount: number): Promise<boolean> {
    try {
      await fetch('/api/py/budgets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, limit_amount }),
        signal: AbortSignal.timeout(3000),
      });
    } catch (err) {
      console.warn('[StorageService] Falha ao salvar orçamento remoto:', err);
    }

    // Salvar localmente
    const current = await this.getBudgets();
    current[category] = limit_amount;
    localStorage.setItem(LOCAL_STORAGE_BUDGETS_KEY, JSON.stringify(current));
    return true;
  }

  // --- Summary & Calculation ---

  static async getSummary(month?: string): Promise<FinancialSummary> {
    const transactions = await this.getTransactions(month);
    const budgets = await this.getBudgets();

    const total_income = transactions
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + Number(t.amount), 0);

    const total_fixed = transactions
      .filter((t) => t.type === 'fixed')
      .reduce((acc, t) => acc + Number(t.amount), 0);

    const total_variable = transactions
      .filter((t) => t.type === 'variable')
      .reduce((acc, t) => acc + Number(t.amount), 0);

    const total_expenses = total_fixed + total_variable;
    const net_balance = total_income - total_expenses;

    const category_breakdown: Record<string, number> = {};
    for (const t of transactions) {
      if (t.type === 'fixed' || t.type === 'variable') {
        category_breakdown[t.category] = (category_breakdown[t.category] || 0) + Number(t.amount);
      }
    }

    const budget_alerts: BudgetAlert[] = [];
    for (const [cat, spent] of Object.entries(category_breakdown)) {
      const limit = budgets[cat];
      if (limit && limit > 0) {
        const percentage = Math.round((spent / limit) * 100);
        budget_alerts.push({
          category: cat,
          spent,
          limit,
          percentage,
          exceeded: spent > limit,
          remaining: Math.max(0, limit - spent),
        });
      }
    }

    const savings_rate = total_income > 0 ? Math.round(Math.max(0, (net_balance / total_income) * 100) * 10) / 10 : 0;

    return {
      total_income,
      total_fixed,
      total_variable,
      total_expenses,
      net_balance,
      savings_rate,
      transaction_count: transactions.length,
      category_breakdown,
      budget_alerts,
    };
  }

  // --- Local Cache Helpers ---

  private static updateLocalCache(tx: Transaction) {
    const local = localStorage.getItem(LOCAL_STORAGE_KEY);
    let list: Transaction[] = [];
    if (local) {
      try {
        list = JSON.parse(local);
      } catch {}
    }
    const idx = list.findIndex((item) => item.id === tx.id);
    if (idx >= 0) {
      list[idx] = tx;
    } else {
      list.unshift(tx);
    }
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  }

  static async seedDefaultData(): Promise<Transaction[]> {
    try {
      await fetch('/api/py/seed', { method: 'POST', signal: AbortSignal.timeout(3000) });
    } catch {}

    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const defaults: Transaction[] = [
      {
        id: 'tx_seed_1',
        title: 'Salário Mensal CLT',
        date: `${currentMonth}-05`,
        description: 'Remuneração mensal fixa líquida',
        amount: 6500.0,
        category: 'Salário',
        type: 'income',
      },
      {
        id: 'tx_seed_2',
        title: 'Projeto Freelance Consultoria',
        date: `${currentMonth}-18`,
        description: 'Serviço prestado de análise',
        amount: 1800.0,
        category: 'Freelance',
        type: 'income',
      },
      {
        id: 'tx_seed_3',
        title: 'Aluguel & Condomínio',
        date: `${currentMonth}-10`,
        description: 'Moradia mensal fixa',
        amount: 2200.0,
        category: 'Moradia',
        type: 'fixed',
      },
      {
        id: 'tx_seed_4',
        title: 'Plano de Saúde Familiar',
        date: `${currentMonth}-12`,
        description: 'Mensalidade do convênio médico',
        amount: 650.0,
        category: 'Saúde',
        type: 'fixed',
      },
      {
        id: 'tx_seed_5',
        title: 'Internet Fibra 600MB',
        date: `${currentMonth}-15`,
        description: 'Conta fixa de telecom',
        amount: 160.0,
        category: 'Contas',
        type: 'fixed',
      },
      {
        id: 'tx_seed_6',
        title: 'Supermercado Mensal',
        date: `${currentMonth}-08`,
        description: 'Compras de mantimentos essenciais',
        amount: 820.5,
        category: 'Alimentação',
        type: 'variable',
      },
      {
        id: 'tx_seed_7',
        title: 'Combustível Posto Ipiranga',
        date: `${currentMonth}-14`,
        description: 'Abastecimento tanque do carro',
        amount: 210.0,
        category: 'Transporte',
        type: 'variable',
      },
      {
        id: 'tx_seed_8',
        title: 'Restaurante Executivo',
        date: `${currentMonth}-19`,
        description: 'Almoço durante a semana',
        amount: 72.0,
        category: 'Alimentação',
        type: 'variable',
      },
      {
        id: 'tx_seed_9',
        title: 'Farmácia Medicamentos',
        date: `${currentMonth}-21`,
        description: 'Remédios e itens de higiene',
        amount: 88.0,
        category: 'Saúde',
        type: 'variable',
      },
      {
        id: 'tx_seed_10',
        title: 'Cinema e Lanche Final de Semana',
        date: `${currentMonth}-23`,
        description: 'Ingressos e pipoca',
        amount: 145.0,
        category: 'Lazer',
        type: 'variable',
      },
    ];

    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(defaults));
    return defaults;
  }
}
