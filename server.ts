import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import http from 'http';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const PYTHON_PORT = 8001;

app.use(express.json());

// Spawn Python backend process
console.log('[MoziCash] Inicializando serviço de persistência em Python...');
const pythonProcess = spawn('python3', [path.join(__dirname, 'backend', 'server.py'), '--port', String(PYTHON_PORT)], {
  stdio: 'inherit',
});

pythonProcess.on('error', (err) => {
  console.error('[MoziCash Python Backend] Erro ao iniciar subprocesso Python:', err);
});

pythonProcess.on('exit', (code, signal) => {
  console.log(`[MoziCash Python Backend] Processo encerrado com código ${code} e sinal ${signal}`);
});

process.on('exit', () => {
  pythonProcess.kill();
});
process.on('SIGINT', () => {
  pythonProcess.kill();
  process.exit();
});
process.on('SIGTERM', () => {
  pythonProcess.kill();
  process.exit();
});

// Proxy helper for Python backend
const forwardToPython = (req: express.Request, res: express.Response, targetPath: string) => {
  const options: http.RequestOptions = {
    hostname: '127.0.0.1',
    port: PYTHON_PORT,
    path: targetPath,
    method: req.method,
    headers: {
      ...req.headers,
      host: `127.0.0.1:${PYTHON_PORT}`,
    },
  };

  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode || 500, proxyRes.headers);
    proxyRes.pipe(res);
  });

  proxyReq.on('error', (err) => {
    console.error('[Proxy Error to Python]', err);
    res.status(502).json({ error: 'Erro de comunicação com o backend Python', details: err.message });
  });

  if (['POST', 'PUT', 'PATCH'].includes(req.method) && req.body) {
    const bodyData = JSON.stringify(req.body);
    proxyReq.setHeader('Content-Length', Buffer.byteLength(bodyData));
    proxyReq.write(bodyData);
  }
  proxyReq.end();
};

// Route: Python Backend Proxy
app.all('/api/py/*', (req, res) => {
  const targetPath = req.originalUrl.replace('/api/py', '/api');
  forwardToPython(req, res, targetPath);
});

// Health check for both services
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    gateway: 'Node.js Express (Port 3000)',
    pythonService: `http://127.0.0.1:${PYTHON_PORT}`,
    timestamp: new Date().toISOString(),
  });
});

// Gemini AI Setup
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

// AI Endpoint: Parse Natural Language / Transcribed Voice into structured financial transaction
app.post('/api/ai/parse-expense', async (req, res) => {
  const { text } = req.body;
  if (!text || typeof text !== 'string') {
    res.status(400).json({ error: 'Texto para processamento é obrigatório.' });
    return;
  }

  const todayStr = new Date().toISOString().split('T')[0];

  const ai = getAiClient();
  if (ai) {
    try {
      const prompt = `Você é o extrator financeiro inteligente do MoziCash.
Analise a mensagem ou transcrição de áudio do usuário e extraia os campos financeiros da transação.
Data atual para referência: ${todayStr}.

Entrada do usuário: "${text}"

Regras:
1. "title": Nome objetivo e claro da transação (ex: "Almoço Restaurante", "Combustível", "Salário Mensal", "Conta de Luz").
2. "date": No formato YYYY-MM-DD. Se o usuário disser "hoje", use "${todayStr}". Se disser "ontem", use a data anterior. Se disser um dia específico (ex: "dia 15"), adapte no mês corrente. Se omitir, use "${todayStr}".
3. "description": Breve descrição ou detalhe mencionado (se nenhum, descreva sucintamente).
4. "amount": Valor numérico positivo (ex: se disser "45 reais", retorne 45.0. Se disser "32 e 50", retorne 32.5).
5. "category": Escolha a mais adequada entre: "Salário", "Freelance", "Investimentos", "Moradia", "Contas", "Alimentação", "Transporte", "Saúde", "Educação", "Lazer", "Assinaturas", "Compras", "Outros".
6. "type": Deve ser estritamente:
   - "income" se for receita/salário/ganho/depósito
   - "fixed" se for conta fixa periódica (aluguel, condomínio, plano de saúde, internet, mensalidade de escola)
   - "variable" para despesas do dia a dia (almoço, mercado, gasolina, farmácia, lazer, compras).`;

      const aiPromise = ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              date: { type: Type.STRING },
              description: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              category: { type: Type.STRING },
              type: { type: Type.STRING },
            },
            required: ['title', 'date', 'description', 'amount', 'category', 'type'],
          },
        },
      });

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('AI request timeout')), 3000)
      );

      const response: any = await Promise.race([aiPromise, timeoutPromise]);
      const parsed = JSON.parse(response.text || '{}');
      res.json({ success: true, data: parsed, source: 'gemini' });
      return;
    } catch (err: any) {
      console.warn('[Gemini AI Parse Notice, using instant heuristic fallback]:', err.message);
    }
  }

  // Fallback Heurística Inteligente em Português / Inglês
  const lower = text.toLowerCase();
  
  // Extrair valor monetário
  const valMatch = lower.match(/(?:r\$|\$)?\s*(\d+[.,]?\d*)/);
  let amount = 0;
  if (valMatch) {
    amount = parseFloat(valMatch[1].replace(',', '.'));
  }

  // Identificar tipo
  let type: 'income' | 'fixed' | 'variable' = 'variable';
  if (lower.includes('salário') || lower.includes('recebi') || lower.includes('freelance') || lower.includes('renda') || lower.includes('depósito') || lower.includes('receita')) {
    type = 'income';
  } else if (lower.includes('aluguel') || lower.includes('condomínio') || lower.includes('internet') || lower.includes('plano de saúde') || lower.includes('assinatura') || lower.includes('mensalidade')) {
    type = 'fixed';
  }

  // Identificar categoria
  let category = 'Outros';
  if (lower.includes('almoço') || lower.includes('jantar') || lower.includes('mercado') || lower.includes('comida') || lower.includes('restaurante') || lower.includes('ifood') || lower.includes('supermercado')) {
    category = 'Alimentação';
  } else if (lower.includes('gasolina') || lower.includes('uber') || lower.includes('transporte') || lower.includes('posto') || lower.includes('ônibus') || lower.includes('combustível')) {
    category = 'Transporte';
  } else if (lower.includes('farmácia') || lower.includes('remédio') || lower.includes('médico') || lower.includes('saúde') || lower.includes('hospital')) {
    category = 'Saúde';
  } else if (lower.includes('cinema') || lower.includes('bar') || lower.includes('festa') || lower.includes('jogo') || lower.includes('lazer')) {
    category = 'Lazer';
  } else if (lower.includes('aluguel') || lower.includes('casa') || lower.includes('apartamento') || lower.includes('moradia')) {
    category = 'Moradia';
  } else if (lower.includes('salário') || lower.includes('pagamento')) {
    category = 'Salário';
  }

  res.json({
    success: true,
    data: {
      title: text.length > 30 ? text.slice(0, 30) + '...' : text,
      date: todayStr,
      description: text,
      amount: amount || 50.0,
      category: category,
      type: type,
    },
    source: 'heuristic',
  });
});

// AI Endpoint: Generate Personal Financial Savings Insights based on real spending habits
app.post('/api/ai/insights', async (req, res) => {
  const { summary, transactions, language = 'pt' } = req.body;

  const ai = getAiClient();
  if (ai) {
    try {
      const prompt = `Você é um analista sênior de finanças pessoais do MoziCash.
Analise os dados financeiros do usuário abaixo e forneça 3 a 4 insights estratégicos, realistas e motivadores sobre como economizar dinheiro e otimizar seus hábitos de consumo.

Idioma desejado da resposta: ${language === 'en' ? 'Inglês' : 'Português'}.

Resumo Financeiro do Período:
- Receita Total: R$ ${summary?.total_income || 0}
- Gastos Fixos Totais: R$ ${summary?.total_fixed || 0}
- Gastos Variáveis Totais: R$ ${summary?.total_variable || 0}
- Saldo Líquido: R$ ${summary?.net_balance || 0}
- Taxa de Poupança: ${summary?.savings_rate || 0}%
- Distribuição por Categorias: ${JSON.stringify(summary?.category_breakdown || {})}
- Alertas de Orçamento: ${JSON.stringify(summary?.budget_alerts || [])}

Últimas transações representativas:
${JSON.stringify((transactions || []).slice(0, 8))}

Instruções:
- Retorne um JSON com uma lista "insights", onde cada item tem:
  - "id": string única
  - "type": "warning" | "tip" | "achievement" | "opportunity"
  - "title": título impactante e direto (máximo 6 palavras)
  - "description": explicação analítica precisa com números do próprio usuário
  - "potential_savings": valor numérico aproximado de economia mensal estimada se a dica for aplicada
  - "action": recomendação prática em 1 frase curta.`;

      const aiPromise = ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              insights: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    type: { type: Type.STRING },
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    potential_savings: { type: Type.NUMBER },
                    action: { type: Type.STRING },
                  },
                  required: ['id', 'type', 'title', 'description', 'potential_savings', 'action'],
                },
              },
            },
            required: ['insights'],
          },
        },
      });

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('AI request timeout')), 3000)
      );

      const response: any = await Promise.race([aiPromise, timeoutPromise]);
      const parsed = JSON.parse(response.text || '{}');
      res.json({ success: true, insights: parsed.insights || [], source: 'gemini' });
      return;
    } catch (err: any) {
      console.warn('[Gemini AI Insights Notice, using expert heuristic algorithm]:', err.message);
    }
  }

  // Algoritmo analítico especialista (Fallback robusto e instantâneo)
  const isEn = language === 'en';
  const totalIncome = summary?.total_income || 1;
  const totalFixed = summary?.total_fixed || 0;
  const totalVariable = summary?.total_variable || 0;
  const fixedRatio = (totalFixed / totalIncome) * 100;
  const variableRatio = (totalVariable / totalIncome) * 100;

  const fallbackInsights = [];

  // Regra 50-30-20 análise de gastos fixos
  if (fixedRatio > 50) {
    fallbackInsights.push({
      id: 'fix_1',
      type: 'warning',
      title: isEn ? 'High Fixed Expenses Ratio' : 'Atenção aos Gastos Fixos',
      description: isEn
        ? `Your essential fixed costs represent ${fixedRatio.toFixed(1)}% of your income (above the 50% golden threshold). Renegotiating recurring subscriptions or bills can free up cash flow.`
        : `Seus custos fixos comprometem ${fixedRatio.toFixed(1)}% da sua receita (acima do patamar ideal de 50%). Renegociar assinaturas ou contratos pode desafogar seu caixa.`,
      potential_savings: Math.round(totalFixed * 0.1),
      action: isEn ? 'Review recurring monthly subscriptions and utility plans.' : 'Revise suas assinaturas recorrentes e planos de consumo.',
    });
  } else {
    fallbackInsights.push({
      id: 'fix_ok',
      type: 'achievement',
      title: isEn ? 'Controlled Fixed Costs' : 'Custos Fixos Sob Controle',
      description: isEn
        ? `Your fixed costs are at ${fixedRatio.toFixed(1)}% of income, maintaining healthy breathing room for emergency reserves.`
        : `Seus custos essenciais consomem ${fixedRatio.toFixed(1)}% da renda, mantendo uma excelente margem de segurança para poupança.`,
      potential_savings: 0,
      action: isEn ? 'Keep prioritizing long-term savings.' : 'Mantenha a priorização da sua reserva de emergência.',
    });
  }

  // Oportunidade em Alimentação ou Lazer
  const catBreakdown = summary?.category_breakdown || {};
  const foodCost = catBreakdown['Alimentação'] || catBreakdown['Food'] || 0;
  if (foodCost > totalIncome * 0.15) {
    fallbackInsights.push({
      id: 'var_food',
      type: 'opportunity',
      title: isEn ? 'Dining & Groceries Optimization' : 'Otimização em Alimentação',
      description: isEn
        ? `You spent R$ ${foodCost} on food this month. Meal planning and reducing weekly food delivery can save up to 20%.`
        : `Você investiu R$ ${foodCost.toFixed(2)} em alimentação este mês. Planejar refeições e reduzir entregas por app pode gerar 20% de economia direta.`,
      potential_savings: Math.round(foodCost * 0.2),
      action: isEn ? 'Set a weekly dining cap and cook more at home.' : 'Defina um teto semanal para refeições fora de casa.',
    });
  }

  // Dica Geral de Reserva
  fallbackInsights.push({
    id: 'tip_reserve',
    type: 'tip',
    title: isEn ? 'Automatic Wealth Building' : 'Aporte Automático no Início do Mês',
    description: isEn
      ? 'Pay yourself first: schedule an automatic transfer of 15% to 20% of your salary directly to investments as soon as it arrives.'
      : 'Pague-se primeiro: programe a transferência automática de 15% a 20% do salário para investimentos logo no dia do pagamento.',
    potential_savings: Math.round(totalIncome * 0.15),
    action: isEn ? 'Automate transfers to a yield-bearing emergency account.' : 'Automatize seus investimentos antes de iniciar as despesas do mês.',
  });

  res.json({ success: true, insights: fallbackInsights, source: 'heuristic-engine' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[MoziCash] Servidor executando em http://localhost:${PORT}`);
  });
}

startServer();
