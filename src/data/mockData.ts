import { Transaction, BudgetLimit } from '../types/finance';

const today = new Date();
const currentYear = today.getFullYear();
const currentMonth = String(today.getMonth() + 1).padStart(2, '0');
const prefix = `${currentYear}-${currentMonth}`;

export const INITIAL_TRANSACTIONS: Transaction[] = [
  // Receitas
  {
    id: 'tx-rec-1',
    tipo: 'receita',
    titulo: 'Salário Mensal Corporativo',
    data: `${prefix}-05`,
    descricao: 'Depósito em conta corrente - salário fixo líquido',
    valor: 7500.0,
    categoria: 'Salário',
  },
  {
    id: 'tx-rec-2',
    tipo: 'receita',
    titulo: 'Consultoria de Tecnologia Freelance',
    data: `${prefix}-12`,
    descricao: 'Desenvolvimento e consultoria técnica para cliente',
    valor: 1800.0,
    categoria: 'Freelance',
  },

  // Gastos Fixos
  {
    id: 'tx-fix-1',
    tipo: 'fixo',
    titulo: 'Aluguel do Apartamento',
    data: `${prefix}-10`,
    descricao: 'Pagamento mensal de locação residencial',
    valor: 2200.0,
    categoria: 'Moradia & Aluguel',
    pago: true,
  },
  {
    id: 'tx-fix-2',
    tipo: 'fixo',
    titulo: 'Condomínio Residencial',
    data: `${prefix}-10`,
    descricao: 'Taxa condominial ordinária e fundo de reserva',
    valor: 680.0,
    categoria: 'Moradia & Aluguel',
    pago: true,
  },
  {
    id: 'tx-fix-3',
    tipo: 'fixo',
    titulo: 'Internet Fibra Óptica 600Mbps',
    data: `${prefix}-15`,
    descricao: 'Banda larga fixa de alta velocidade para home office',
    valor: 149.9,
    categoria: 'Internet & Telefonia',
    pago: true,
  },
  {
    id: 'tx-fix-4',
    tipo: 'fixo',
    titulo: 'Plano de Saúde Familiar',
    data: `${prefix}-20`,
    descricao: 'Mensalidade do convênio médico com coparticipação',
    valor: 850.0,
    categoria: 'Saúde & Convênio',
    pago: false,
  },
  {
    id: 'tx-fix-5',
    tipo: 'fixo',
    titulo: 'Assinaturas de Streaming & Nuvem',
    data: `${prefix}-18`,
    descricao: 'Netflix, Spotify e armazenamento em nuvem',
    valor: 119.8,
    categoria: 'Assinaturas & Serviços',
    pago: true,
  },

  // Gastos Variáveis
  {
    id: 'tx-var-1',
    tipo: 'variavel',
    titulo: 'Supermercado Mensal - Abastecimento',
    data: `${prefix}-06`,
    descricao: 'Compras de despensa e produtos de limpeza',
    valor: 640.5,
    categoria: 'Supermercado',
  },
  {
    id: 'tx-var-2',
    tipo: 'variavel',
    titulo: 'Combustível - Posto Ipiranga',
    data: `${prefix}-08`,
    descricao: 'Tanque cheio de gasolina aditivada',
    valor: 240.0,
    categoria: 'Transporte & Combustível',
  },
  {
    id: 'tx-var-3',
    tipo: 'variavel',
    titulo: 'Almoço Restaurante Executivo',
    data: `${prefix}-11`,
    descricao: 'Almoço de negócios com colegas de equipe',
    valor: 68.0,
    categoria: 'Alimentação & Restaurantes',
  },
  {
    id: 'tx-var-4',
    tipo: 'variavel',
    titulo: 'Cinema e Jantar no Fim de Semana',
    data: `${prefix}-14`,
    descricao: 'Ingressos IMAX e restaurante japonês',
    valor: 195.0,
    categoria: 'Lazer & Entretenimento',
  },
  {
    id: 'tx-var-5',
    tipo: 'variavel',
    titulo: 'Farmácia - Medicamentos e Vitaminas',
    data: `${prefix}-16`,
    descricao: 'Suplementos vitamínicos e remédios prescritos',
    valor: 112.4,
    categoria: 'Farmácia & Cuidados',
  },
  {
    id: 'tx-var-6',
    tipo: 'variavel',
    titulo: 'Supermercado - Feira e Hortifruti',
    data: `${prefix}-22`,
    descricao: 'Frutas frescas, verduras e carnes para a semana',
    valor: 215.3,
    categoria: 'Supermercado',
  },
];

export const INITIAL_BUDGETS: BudgetLimit[] = [
  { categoria: 'Supermercado', limiteMensal: 1000.0 },
  { categoria: 'Alimentação & Restaurantes', limiteMensal: 600.0 },
  { categoria: 'Transporte & Combustível', limiteMensal: 500.0 },
  { categoria: 'Lazer & Entretenimento', limiteMensal: 450.0 },
  { categoria: 'Farmácia & Cuidados', limiteMensal: 250.0 },
  { categoria: 'Compras Pessoais', limiteMensal: 400.0 },
];
