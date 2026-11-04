# MoziCash

Aplicativo de gestão financeira pessoal com receita mensal, gastos fixos e variáveis e lançamentos recorrentes sugeridos todo mês. Aceita entrada por voz e chat, mostra gráficos, avisa quando um limite de orçamento é atingido, dá dicas de economia e exporta relatórios em PDF/CSV. Tem tema escuro e claro.

**Stack:** React + Tailwind (telas) · Python/FastAPI (backend único) · Supabase (banco PostgreSQL + login) · Google Gemini (IA opcional).

---

## Como rodar localmente para testar

> Este é o caminho mais curto. Cada passo tem uma versão detalhada, com capturas de menu e solução de problemas, em [docs/05-guia-de-configuracao.md](docs/05-guia-de-configuracao.md).

### 1. Pré-requisitos

| Ferramenta | Versão mínima | Verificar |
|------------|---------------|-----------|
| Node.js | 20 | `node --version` |
| Python | 3.10 | `python3 --version` |
| Conta no Supabase | gratuita | https://supabase.com |

No Ubuntu/Debian, instale também o `venv` e o `pip` do Python, que não vêm por padrão:

```bash
sudo apt install python3-venv python3-pip
```

### 2. Preparar o Supabase (uma vez só, ~5 min)

1. Em https://supabase.com, crie um projeto: **New project**, região *South America (São Paulo)*, plano *Free*.
2. Abra **SQL Editor → New query**, cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
3. Para testar mais rápido, desligue a confirmação de e-mail em **Authentication → Sign In / Providers → Email → Confirm email**. Religue antes de usar de verdade.
4. Em **Authentication → URL Configuration**, coloque `http://localhost:5173` em **Site URL**.
5. Em **Project Settings → API Keys** (ou no botão **Connect**), copie a **Project URL** e a chave **publishable/anon** (pública).
   ⚠️ Não use a chave *secret/service_role*.

### 3. Configurar o `.env`

```bash
cp .env.example .env
```

Edite o `.env`:

```dotenv
VITE_SUPABASE_URL="https://abcdefghijk.supabase.co"   # sua Project URL
VITE_SUPABASE_ANON_KEY="sb_publishable_..."
GEMINI_API_KEY=""     # opcional: https://aistudio.google.com/apikey
```

Sem `GEMINI_API_KEY`, o app funciona do mesmo jeito: voz, chat e dicas passam a usar só as regras locais.

### 4. Instalar as dependências

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
npm install
```

### 5. Rodar

**Opção A: um comando só** (Linux/macOS):

```bash
./scripts/dev.sh
```

O script confere `.env`, `.venv` e `node_modules`, sobe o backend (porta 8000) e o frontend (porta 5173). **Ctrl+C** encerra os dois.

**Opção B: dois terminais** (qualquer sistema):

```bash
# Terminal 1: backend
source .venv/bin/activate            # Windows: .venv\Scripts\activate
uvicorn backend.app.main:app --reload --port 8000

# Terminal 2: frontend
npm run dev
```

Abra **http://localhost:5173**.

Para conferir se o backend está de pé:

```bash
curl http://localhost:8000/api/health
# {"status":"ok","supabase_configured":true,"ai_enabled":false}
```

A documentação interativa da API fica em http://localhost:8000/docs.

### 6. Roteiro rápido de teste

| # | O que fazer | O que deve acontecer |
|---|-------------|----------------------|
| 1 | **Criar conta** com e-mail e senha (mín. 6 caracteres) | Entra direto no painel (ou pede para confirmar o e-mail, se a confirmação estiver ligada) |
| 2 | No cartão *"Comece pelo que se repete todo mês"*, cadastre a receita recorrente (ex.: Salário, R$ 6.000, dia 5) e um gasto fixo (ex.: Aluguel, R$ 2.000, dia 10) | Os itens aparecem na aba **Recorrentes** |
| 3 | Volte à **Visão Geral** e clique em **Lançar todos** no quadro verde | Receitas, fixos e saldo livre são atualizados; o quadro some e não duplica |
| 4 | **Novo Registro → Chat**: digite `gastei 45 reais no almoço ontem` → **Extrair** | Título *Almoço*, valor 45,00, data de ontem, categoria *Alimentação*. Revise e salve |
| 5 | **Chat**: `almocei no shopping` | O valor fica **vazio e destacado** (o app não inventa valor) |
| 6 | **Voz** (Chrome/Edge): fale *"gastei 30 reais de uber hoje"* | Mesmo resultado do chat, já preenchido |
| 7 | **Orçamentos & Alertas**: limite de R$ 50 em *Alimentação*; depois lance mais R$ 10 de almoço | Aviso de **limite estourado** na hora de salvar; barra vermelha |
| 8 | **Transações**: clique em *pendente* num gasto fixo | Vira *pago*; o cartão *Gastos fixos* mostra quanto falta pagar |
| 9 | **Transações → CSV** e **PDF** | Os arquivos `mozicash_AAAA-MM.csv/.pdf` baixam só com o mês selecionado; o CSV abre certo no Excel |
| 10 | **Dicas & Economia** | Dicas com os seus números e a origem (*IA* ou *regras*) |
| 11 | Botão ☀️/🌙 no topo | Alterna tema claro/escuro; recarregue a página e a escolha continua |
| 12 | Setas ‹ › ao lado do mês | Cada mês mostra só os próprios lançamentos; os recorrentes aparecem de novo como sugestão |
| 13 | Crie uma **segunda conta** em outra janela anônima | Ela não vê nada da primeira |

A lista completa de critérios de aceite está em [docs/03-criterios-de-teste.md](docs/03-criterios-de-teste.md).

### 7. Testes automáticos

```bash
.venv/bin/pytest backend     # 55 testes do backend (não precisam do Supabase)
npm run lint                 # checagem de tipos do frontend
```

### 8. Simular produção (um único servidor)

```bash
npm run build
.venv/bin/uvicorn backend.app.main:app --port 8000
```

Abra http://localhost:8000. O backend serve a API e as telas compiladas juntos.

### Problemas comuns

| Sintoma | Solução |
|---------|---------|
| Tela de login diz que o Supabase não está configurado | Preencha o `.env` e **reinicie** o frontend |
| `Arquivo .env não encontrado` / `valores de exemplo` (dev.sh) | Passo 3 |
| "Não foi possível conectar ao servidor" | O backend não está rodando (passo 5) |
| "relation ... does not exist" | Rode o `supabase/schema.sql` (passo 2) |
| "E-mail ou senha incorretos" logo após criar a conta | Confirme o e-mail ou desligue *Confirm email* |
| `No module named venv` / `pip` | `sudo apt install python3-venv python3-pip` |
| `Address already in use` | Já há algo na porta 8000/5173. Encerre o processo ou use `API_PORT=8001 ./scripts/dev.sh` |
| Botão de voz indisponível | Use Chrome ou Edge (o Firefox não suporta) |

Mais casos em [docs/05-guia-de-configuracao.md](docs/05-guia-de-configuracao.md#12-problemas-comuns).

---

## Documentação

| Documento | Conteúdo |
|-----------|----------|
| [docs/01-visao-do-produto.md](docs/01-visao-do-produto.md) | Problema, público, regras de negócio, requisitos |
| [docs/02-arquitetura.md](docs/02-arquitetura.md) | Camadas, modelo de dados, fluxos e API |
| [docs/03-criterios-de-teste.md](docs/03-criterios-de-teste.md) | Casos de teste e critério de "pronto" da v1 |
| [docs/04-revisao-tecnica.md](docs/04-revisao-tecnica.md) | Revisão do código original e o que já foi corrigido |
| [docs/05-guia-de-configuracao.md](docs/05-guia-de-configuracao.md) | Guia detalhado: Supabase, Gemini, execução, publicação |
