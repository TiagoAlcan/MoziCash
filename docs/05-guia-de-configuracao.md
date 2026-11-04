# MoziCash — Guia de configuração passo a passo

Este guia leva você do zero até o app rodando com:

- **Supabase** (gratuito): banco de dados online e login por e-mail;
- **Backend Python** (FastAPI): regras de negócio, IA e relatórios;
- **Frontend React**: as telas;
- **Google Gemini** (opcional, gratuito): interpreta voz/chat e gera dicas de economia.

Tempo estimado: 20–30 minutos.

> Os nomes dos menus do Supabase e do Google mudam de vez em quando. Se algum botão estiver com outro nome, procure pelo termo entre parênteses.

---

## 0. Pré-requisitos no computador

| Ferramenta | Versão | Como verificar |
|------------|--------|----------------|
| Node.js | 20 ou superior | `node --version` |
| Python | 3.10 ou superior | `python3 --version` |
| Git | qualquer | `git --version` |

No Ubuntu/Debian, o Python costuma vir **sem** o `venv` e o `pip`. Instale com:

```bash
sudo apt update
sudo apt install python3-venv python3-pip
```

---

## 1. Criar o projeto no Supabase

1. Acesse **https://supabase.com** e clique em **Start your project**. Entre com sua conta do GitHub ou crie uma com e-mail.
2. Clique em **New project**.
3. Preencha:
   - **Name:** `mozicash`
   - **Database Password:** gere uma senha forte e **guarde-a** (você não vai precisar dela no app, só para administrar o banco).
   - **Region:** `South America (São Paulo)`. Fica mais perto de você e responde mais rápido.
   - **Plan:** Free.
4. Clique em **Create new project** e espere 1–2 minutos até o painel ficar pronto.

> O plano gratuito pausa o projeto depois de 7 dias sem uso. Para reativar, basta abrir o painel e clicar em **Restore project**. Os dados não se perdem.

## 2. Criar as tabelas (executar o SQL)

1. No menu lateral do Supabase, abra **SQL Editor**.
2. Clique em **New query** (ou **+**).
3. Abra o arquivo [`supabase/schema.sql`](../supabase/schema.sql) deste repositório, copie **todo** o conteúdo e cole no editor.
4. Clique em **Run** (ou `Ctrl+Enter`). O resultado esperado é *"Success. No rows returned"*.
5. Para conferir, abra **Table Editor**. Devem aparecer 4 tabelas: `transactions`, `recurring_items`, `budgets` e `user_settings`, todas com o selo **RLS enabled**.

O script pode ser executado de novo sem apagar dados. Faça isso sempre que ele for atualizado.

**O que o script cria:**

| Tabela | Conteúdo |
|--------|----------|
| `transactions` | Lançamentos: receitas, gastos fixos e variáveis, cada um com os 5 campos obrigatórios. |
| `recurring_items` | Receitas e gastos fixos que se repetem todo mês (o app os sugere mensalmente). |
| `budgets` | Limites de gasto por categoria e o teto global (`__total__`). |
| `user_settings` | Moeda, idioma e tema de cada usuário. |

Todas as tabelas têm **Row Level Security**: cada usuário só enxerga e altera as próprias linhas, mesmo que alguém tente acessar a API diretamente.

## 3. Configurar o login por e-mail

1. Abra **Authentication → Sign In / Providers** (ou **Providers**) e confirme que **Email** está habilitado (vem ligado por padrão).
2. **Confirmação de e-mail.** Por padrão o Supabase exige que o usuário clique num link enviado por e-mail antes do primeiro login.
   - **Recomendado:** mantenha ligado.
   - **Para testar rápido:** desligue **Confirm email** na mesma tela. Lembre de religar depois.
   - O envio de e-mails do plano gratuito é limitado (poucos por hora). Para uso real, configure um SMTP próprio em **Authentication → Emails → SMTP Settings**.
3. Abra **Authentication → URL Configuration** e preencha:
   - **Site URL:** `http://localhost:5173`
   - Em **Redirect URLs**, adicione `http://localhost:5173` e, quando publicar o app, o endereço público dele.

   Sem isso, o link de confirmação do e-mail leva para um endereço errado.

## 4. Copiar a URL e a chave pública do Supabase

1. Abra **Project Settings → API Keys** (ou clique no botão **Connect** no topo do projeto).
2. Copie:
   - **Project URL**: algo como `https://abcdefghijk.supabase.co`;
   - a chave pública: **Publishable key** (`sb_publishable_...`) ou, em projetos antigos, a **anon public**.

> ⚠️ **Nunca** use a chave **secret** / **service_role**. Ela ignora todas as regras de segurança e não pode ir para o arquivo `.env` do app.

## 5. (Opcional) Criar a chave do Google Gemini

Sem esta chave o app funciona normalmente. Voz, chat e dicas passam a usar só as regras locais, que entendem menos variações de frase.

1. Acesse **https://aistudio.google.com/apikey** com sua conta Google.
2. Clique em **Create API key** e escolha (ou crie) um projeto.
3. Copie a chave (começa com `AIza...`).

O plano gratuito do Gemini tem limite de requisições por minuto e por dia, o que é suficiente para uso pessoal. No plano gratuito, o Google pode usar os textos enviados para melhorar os modelos. O MoziCash envia à IA apenas a frase digitada/falada e **totais agregados** por categoria, nunca a lista completa de lançamentos nem o seu e-mail.

## 6. Criar o arquivo `.env`

Na raiz do projeto:

```bash
cp .env.example .env
```

Abra o `.env` e preencha:

```dotenv
VITE_SUPABASE_URL="https://abcdefghijk.supabase.co"
VITE_SUPABASE_ANON_KEY="sb_publishable_xxxxxxxxxxxxxxxx"
GEMINI_API_KEY="AIza..."        # opcional
```

O mesmo arquivo é lido pelo frontend e pelo backend. Ele está no `.gitignore` e **não deve ser commitado**.

## 7. Instalar as dependências

```bash
# Backend (Python), dentro de um ambiente virtual
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt

# Frontend (Node)
npm install
```

## 8. Rodar em modo desenvolvimento

Atalho (Linux/macOS): `./scripts/dev.sh` confere os pré-requisitos e sobe os dois servidores. **Ctrl+C** encerra ambos.

Ou use **dois terminais**, ambos na raiz do projeto.

**Terminal 1: backend (porta 8000)**

```bash
source .venv/bin/activate
uvicorn backend.app.main:app --reload --port 8000
```

O log deve mostrar algo como:

```
INFO [mozicash] IA (Gemini): ativa
INFO:     Uvicorn running on http://127.0.0.1:8000
```

Se aparecer `Supabase NÃO configurado`, revise o passo 6.

**Terminal 2: frontend (porta 5173)**

```bash
npm run dev
```

Abra **http://localhost:5173**. O Vite repassa as chamadas `/api` para o backend na porta 8000.

**Verificação rápida:**

```bash
curl http://localhost:8000/api/health
# {"status":"ok","supabase_configured":true,"ai_enabled":true}
```

## 9. Primeiro uso

1. Na tela inicial, clique em **Criar conta**, informe e-mail e senha (mínimo 6 caracteres).
2. Se a confirmação de e-mail estiver ligada, abra o e-mail, clique no link e volte para **Entrar**.
3. No painel aparece **"Comece pelo que se repete todo mês"**:
   - cadastre sua **receita recorrente** (ex.: Salário, dia 5);
   - cadastre seus **gastos fixos recorrentes** (aluguel, internet, plano de saúde, assinaturas).
4. Volte à **Visão Geral**. O quadro verde lista os recorrentes do mês. Ajuste algum valor se necessário e clique em **Lançar todos**.
5. Registre gastos do dia a dia por **+ Novo registro**, **Voz** ou **Chat** (ex.: *"gastei 45 no almoço hoje"*). Revise os campos e salve.
6. Em **Orçamentos & Alertas**, defina limites por categoria e/ou o teto global.
7. Em **Transações**, use **CSV** ou **PDF** para exportar o mês selecionado.

No mês seguinte, os recorrentes aparecem de novo como sugestão. Nada é lançado sem a sua confirmação.

> **Voz:** funciona no Chrome, Edge e Safari (o Firefox não oferece suporte). O navegador pede permissão de microfone na primeira vez. Fora de `localhost`, só funciona com HTTPS.

## 10. Rodar os testes

```bash
source .venv/bin/activate
pytest backend          # 55 testes: parser de frases, cálculos, relatórios, API
npm run lint            # checagem de tipos do frontend
```

Os testes do backend usam um banco em memória e não precisam do Supabase.

## 11. Publicar (servidor único)

Em produção, o próprio backend Python entrega as telas compiladas:

```bash
npm run build                                           # gera dist/
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 # API + telas na mesma porta
```

Para hospedar de graça, use um serviço que rode Python e Node no build, como **Render** (Web Service gratuito) ou **Railway**:

- **Build command:** `pip install -r backend/requirements.txt && npm ci && npm run build`
- **Start command:** `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`
- **Variáveis de ambiente:** as mesmas do `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`). As `VITE_*` precisam existir **no momento do build**.
- No Supabase (passo 3), adicione o endereço público em **Site URL** e **Redirect URLs**.

## 12. Problemas comuns

| Sintoma | Causa provável | Solução |
|---------|----------------|---------|
| Tela de login diz que o Supabase não foi configurado | `.env` ausente ou com os valores de exemplo | Refaça o passo 6 e **reinicie** o `npm run dev`. |
| "E-mail ou senha incorretos" logo após criar a conta | E-mail ainda não confirmado | Clique no link do e-mail ou desligue *Confirm email* (passo 3). |
| Link de confirmação abre página com erro | *Site URL* errada | Passo 3, item 3. |
| "Não foi possível conectar ao servidor" | Backend parado | Rode o Terminal 1 (passo 8). |
| Erro 500 "Supabase não configurado" | Backend iniciado antes do `.env` existir | Pare (`Ctrl+C`) e suba o backend de novo. |
| "Erro no banco de dados: relation ... does not exist" | SQL não executado | Passo 2. |
| "Sessão inválida ou expirada" | Login venceu | Entre novamente. |
| Dicas sempre dizem "Gerado pelas regras (sem IA)" | Sem `GEMINI_API_KEY`, chave inválida ou limite gratuito atingido | Confira a chave; veja o log do backend (`Falha na chamada ao Gemini`). Se o modelo padrão não existir mais, defina `GEMINI_MODEL` no `.env`. |
| `ModuleNotFoundError: backend` | Comando rodado fora da raiz do projeto | Rode o `uvicorn` na pasta raiz. |
| `No module named venv` / `pip` | Python do sistema sem esses pacotes | Passo 0. |
| Botão de voz indisponível | Navegador sem Web Speech API (ex.: Firefox) | Use Chrome/Edge ou a aba Chat. |
