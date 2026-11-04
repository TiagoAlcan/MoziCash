const pad = (n: number) => String(n).padStart(2, '0');

/** Data de hoje no fuso horário LOCAL do usuário (AAAA-MM-DD). */
export const localToday = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Mês atual no fuso local (AAAA-MM). */
export const currentMonth = (): string => localToday().slice(0, 7);

export const shiftMonth = (month: string, delta: number): string => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

export const formatMonthLabel = (month: string, lang: 'pt' | 'en'): string => {
  const [y, m] = month.split('-').map(Number);
  const label = new Date(y, m - 1, 1).toLocaleDateString(lang === 'pt' ? 'pt-BR' : 'en-US', {
    month: 'long',
    year: 'numeric',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
};
