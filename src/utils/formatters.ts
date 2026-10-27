import { CurrencyConfig, Transaction } from '../types/finance';

export function formatCurrency(amount: number, config: CurrencyConfig): string {
  try {
    return new Intl.NumberFormat(config.locale, {
      style: 'currency',
      currency: config.code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch (e) {
    return `${config.symbol} ${amount.toFixed(2)}`;
  }
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const [year, month, day] = dateStr.split('-');
    if (year && month && day) {
      return `${day}/${month}/${year}`;
    }
    const d = new Date(dateStr);
    return d.toLocaleDateString('pt-BR');
  } catch (e) {
    return dateStr;
  }
}

export function exportTransactionsToCSV(transactions: Transaction[], currency: CurrencyConfig, filenamePrefix = 'relatorio-financeiro') {
  const headers = ['Tipo', 'Título', 'Data', 'Descrição', 'Valor', 'Categoria', 'Status/Quitação'];

  const rows = transactions.map((t) => {
    const tipoLabel = t.tipo === 'receita' ? 'Receita' : t.tipo === 'fixo' ? 'Gasto Fixo' : 'Gasto Variável';
    const statusLabel = t.tipo === 'fixo' ? (t.pago ? 'Pago' : 'Pendente') : 'N/A';
    
    // Escape quotes in strings
    const escape = (val: string | number) => `"${String(val || '').replace(/"/g, '""')}"`;

    return [
      escape(tipoLabel),
      escape(t.titulo),
      escape(formatDate(t.data)),
      escape(t.descricao || ''),
      escape(t.valor.toFixed(2)),
      escape(t.categoria),
      escape(statusLabel),
    ].join(';');
  });

  // UTF-8 BOM so Microsoft Excel correctly displays accents like "Alimentação", "Salário"
  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filenamePrefix}-${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function triggerPrintReport() {
  window.print();
}
