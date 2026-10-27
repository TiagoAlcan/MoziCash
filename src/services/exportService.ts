import { Transaction, FinancialSummary, CurrencyCode, LanguageCode } from '../types/financial.ts';
import { formatCurrency, formatDate } from './i18n.ts';

export class ExportService {
  static exportToCSV(
    transactions: Transaction[],
    filename: string = 'mozicash_relatorio_financeiro.csv',
    currency: CurrencyCode = 'BRL',
    lang: LanguageCode = 'pt'
  ) {
    const isPt = lang === 'pt';
    const headers = isPt
      ? ['ID', 'Título', 'Data', 'Tipo', 'Categoria', 'Valor', 'Descrição']
      : ['ID', 'Title', 'Date', 'Type', 'Category', 'Amount', 'Description'];

    const typeLabels: Record<string, string> = {
      income: isPt ? 'Receita' : 'Income',
      fixed: isPt ? 'Gasto Fixo' : 'Fixed Expense',
      variable: isPt ? 'Gasto Variável' : 'Variable Expense',
    };

    const rows = transactions.map((t) => [
      t.id,
      `"${(t.title || '').replace(/"/g, '""')}"`,
      formatDate(t.date, lang),
      typeLabels[t.type] || t.type,
      `"${(t.category || '').replace(/"/g, '""')}"`,
      t.amount.toFixed(2),
      `"${(t.description || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  static printPDFReport(
    summary: FinancialSummary,
    transactions: Transaction[],
    period: string,
    currency: CurrencyCode = 'BRL',
    lang: LanguageCode = 'pt'
  ) {
    const isPt = lang === 'pt';
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert(isPt ? 'Por favor habilite popups para imprimir o relatório PDF.' : 'Please allow popups to print the PDF report.');
      return;
    }

    const typeLabels: Record<string, string> = {
      income: isPt ? 'Receita' : 'Income',
      fixed: isPt ? 'Gasto Fixo' : 'Fixed Expense',
      variable: isPt ? 'Gasto Variável' : 'Variable Expense',
    };

    const rowsHtml = transactions
      .map(
        (t) => `
        <tr>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 13px;">${formatDate(t.date, lang)}</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 600;">${t.title}</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 13px;">${t.category}</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 13px;">${typeLabels[t.type] || t.type}</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-family: monospace; text-align: right; color: ${
            t.type === 'income' ? '#16a34a' : '#dc2626'
          }">
            ${t.type === 'income' ? '+' : '-'} ${formatCurrency(t.amount, currency, lang)}
          </td>
        </tr>
      `
      )
      .join('');

    const categoriesHtml = Object.entries(summary.category_breakdown)
      .map(
        ([cat, val]) => `
        <div style="display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #e2e8f0; font-size: 13px;">
          <span>${cat}</span>
          <strong style="font-family: monospace;">${formatCurrency(val, currency, lang)}</strong>
        </div>
      `
      )
      .join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>MoziCash - ${isPt ? 'Relatório Financeiro' : 'Financial Report'}</title>
          <style>
            body { font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #1e293b; padding: 32px; max-width: 800px; margin: 0 auto; }
            h1 { font-size: 24px; margin-bottom: 4px; color: #0f172a; }
            .header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px; }
            .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 24px; }
            .kpi-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
            .kpi-title { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 600; margin-bottom: 4px; }
            .kpi-val { font-size: 18px; font-weight: 700; font-family: monospace; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; }
            th { text-align: left; padding: 8px; background: #f1f5f9; font-size: 11px; text-transform: uppercase; color: #475569; }
            @media print {
              body { padding: 0; }
              button { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <h1>MoziCash</h1>
              <p style="margin: 0; font-size: 14px; color: #64748b;">${isPt ? 'Relatório Executivo de Saldos & Despesas' : 'Executive Balance & Expense Report'}</p>
            </div>
            <div style="text-align: right; font-size: 13px; color: #64748b;">
              <strong>${isPt ? 'Período' : 'Period'}:</strong> ${period || (isPt ? 'Geral' : 'All')}<br>
              <span>${isPt ? 'Gerado em' : 'Generated'}: ${new Date().toLocaleDateString()}</span>
            </div>
          </div>

          <div class="kpi-grid">
            <div class="kpi-card">
              <div class="kpi-title">${isPt ? 'Receita Total' : 'Total Income'}</div>
              <div class="kpi-val" style="color: #16a34a;">${formatCurrency(summary.total_income, currency, lang)}</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-title">${isPt ? 'Gastos Fixos' : 'Fixed Costs'}</div>
              <div class="kpi-val" style="color: #ea580c;">${formatCurrency(summary.total_fixed, currency, lang)}</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-title">${isPt ? 'Gastos Variáveis' : 'Variable Costs'}</div>
              <div class="kpi-val" style="color: #0284c7;">${formatCurrency(summary.total_variable, currency, lang)}</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-title">${isPt ? 'Saldo Líquido' : 'Net Balance'}</div>
              <div class="kpi-val" style="color: ${summary.net_balance >= 0 ? '#16a34a' : '#dc2626'};">${formatCurrency(
      summary.net_balance,
      currency,
      lang
    )}</div>
            </div>
          </div>

          <div style="margin-bottom: 24px; padding: 16px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
            <h3 style="font-size: 14px; margin-top: 0; margin-bottom: 8px;">${isPt ? 'Distribuição por Categorias' : 'Category Distribution'}</h3>
            ${categoriesHtml}
          </div>

          <h3 style="font-size: 15px; margin-bottom: 8px;">${isPt ? 'Detalhamento de Lançamentos' : 'Transaction Ledger'}</h3>
          <table>
            <thead>
              <tr>
                <th>${isPt ? 'Data' : 'Date'}</th>
                <th>${isPt ? 'Título' : 'Title'}</th>
                <th>${isPt ? 'Categoria' : 'Category'}</th>
                <th>${isPt ? 'Tipo' : 'Type'}</th>
                <th style="text-align: right;">${isPt ? 'Valor' : 'Amount'}</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div style="margin-top: 32px; text-align: center;">
            <button onclick="window.print()" style="padding: 10px 20px; background: #0f172a; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer;">
              ${isPt ? 'Imprimir / Salvar como PDF' : 'Print / Save as PDF'}
            </button>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
  }
}
