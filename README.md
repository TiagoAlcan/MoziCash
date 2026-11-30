# MoziCash

Aplicativo de finanças pessoais que responde uma pergunta: **quanto eu ainda posso gastar este mês?**

Você cadastra a receita e os gastos fixos uma vez, registra os gastos do dia a dia por voz ou por texto ("almoço 32 reais") e o app mostra o que sobra até o fim do mês, avisa quando um limite de categoria está perto de estourar e sugere onde economizar.

- **App publicado:** https://mozicash.vercel.app
- **Manual do usuário (PDF, com prints):** [docs/MoziCash-manual-do-usuario.pdf](docs/MoziCash-manual-do-usuario.pdf)

**Stack:** React + Tailwind (telas) · Python/FastAPI (API) · Supabase (PostgreSQL + login) · Google Gemini Flash / Flash Lite (IA opcional) · Vercel (hospedagem).

## Arquitetura

![Arquitetura do MoziCash: entradas por voz, texto, foto e recorrentes passam pelo navegador, pela API com regras e Gemini, e viram lançamentos revisados e o plano de economia](docs/arquitetura.svg)

Cada linha do desenho é um caminho de entrada, da esquerda (o que a pessoa faz) para a direita (o que ela vê pronto):

| Entrada | No navegador | Na API (NLP) | Resultado |
|---------|--------------|--------------|-----------|
| **Voz** | O Mozi grava o áudio e converte para WAV 16 kHz | `/api/assistant/voice`: o Gemini transcreve e extrai o lançamento | Cartão "Entendi assim" para confirmar |
| **Texto** | Chat do Mozi, que aceita correções ("foi 45", "foi ontem") | `/api/assistant/parse`: regras locais + Gemini + conferência | Lançamento salvo só depois da confirmação |
| **Foto da nota** | Arquivo, webcam ou arrastar no computador; câmera ou galeria no celular | `/api/receipts/scan`: o Gemini lê os itens | Um lançamento por categoria |
| **Recorrentes** | Receita e contas fixas cadastradas uma vez | `finance.py` + `insights.py` | Resumo do mês e "Onde economizar" |

- **Conferência (NLP):** antes de salvar, a API compara o que a IA extraiu com a frase original (valor citado, data no futuro ou antiga, categoria não reconhecida) e devolve os pontos a confirmar.
- **Sem IA, o app continua funcionando:** frases, correções e dicas caem nas regras locais. Só a leitura de nota e a transcrição de áudio dependem do Gemini (sem ele, a voz usa o reconhecimento do navegador).
- **Dados:** o Supabase guarda tudo com Row Level Security; cada pessoa só vê os próprios lançamentos.

Detalhes de camadas, modelo de dados e rotas: [docs/02-arquitetura.md](docs/02-arquitetura.md). O desenho fica em [`docs/arquitetura.svg`](docs/arquitetura.svg).

---

## Sumário

1. [Rodar localmente](#1-rodar-localmente)
2. [Roteiro rápido de teste](#2-roteiro-rápido-de-teste)
3. [Testes automáticos](#3-testes-automáticos)
4. [Publicação (Vercel)](#4-publicação-vercel)
5. [IA: Flash e Flash Lite](#5-ia-flash-e-flash-lite)
6. [Segurança](#6-segurança)
7. [Manual do usuário](#7-manual-do-usuário)
8. [Problemas comuns](#8-problemas-comuns)
9. [Documentação](#9-documentação)

---

## 1. Rodar localmente

> Versão detalhada, com solução de problemas: [docs/05-guia-de-configuracao.md](docs/05-guia-de-configuracao.md).

### 1.1 Pré-requisitos

| Ferramenta | Versão mínima | Verificar |
|------------|---------------|-----------|
| Node.js | 20 | `node --version` |
| Python | 3.10 (a Vercel usa 3.12) | `python3 --version` |
| Conta no Supabase | gratuita | https://supabase.com |

No Ubuntu/Debian, o Python vem sem `venv` e `pip`:

```bash
sudo apt install python3-venv python3-pip
```

### 1.2 Preparar o Supabase (uma vez só, ~5 min)

1. Em https://supabase.com, crie um projeto (**New project**, plano *Free*).
2. Abra **SQL Editor → New query**, cole todo o [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**. O script pode ser rodado de novo sem perder dados; rode sempre que ele mudar.
3. Em **Authentication → Providers → Email**, defina a **senha mínima em 8 caracteres** (igual à regra do app).
4. Em **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:5173` (em produção, o endereço público; ver [seção 4](#4-publicação-vercel)).
   - **Redirect URLs:** `http://localhost:5173/**`.
5. Em **Project Settings → API Keys**, copie a **Project URL** e a chave **publishable** (`sb_publishable_...`).
   ⚠️ Nunca use a chave *secret/service_role*.

> Para testar sem e-mail, desligue **Confirm email** em *Authentication → Providers → Email*. Religue antes de usar de verdade.

### 1.3 Configurar o `.env`

```bash
cp .env.example .env
```

```dotenv
VITE_SUPABASE_URL="https://abcdefghijk.supabase.co"
VITE_SUPABASE_ANON_KEY="sb_publishable_..."
GEMINI_API_KEY=""     # opcional: https://aistudio.google.com/apikey
```

Sem `GEMINI_API_KEY`, o app funciona do mesmo jeito: voz, chat e dicas usam só as regras locais. O `.env` está no `.gitignore` e não deve ser commitado.

### 1.4 Instalar e rodar

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
npm install

./scripts/dev.sh        # sobe backend (8000) e frontend (5173); Ctrl+C encerra os dois
```

Abra **http://localhost:5173**. Sem o script, use dois terminais:

```bash
.venv/bin/uvicorn backend.app.main:app --reload --port 8000   # terminal 1
npm run dev                                                   # terminal 2
```

Saúde do backend: `curl http://localhost:8000/api/health`. Documentação interativa da API: http://localhost:8000/docs (só localmente; em produção ela não é publicada).

---

## 2. Roteiro rápido de teste

| # | O que fazer | O que deve acontecer |
|---|-------------|----------------------|
| 1 | Abrir o app pela primeira vez | A tela abre em **Criar conta**. A regra "Pelo menos 8 caracteres" fica verde ao digitar a senha |
| 2 | **Criar conta** (com *Confirm email* ligado) | Tela **Confirme seu e-mail**, com o endereço usado e o botão **Reenviar e-mail** (libera após 60 s) |
| 3 | Clicar no link do e-mail | Volta ao app já logado, com o quadro **Primeiros passos (0 de 3)** |
| 4 | **Cadastrar receita** (Salário, R$ 6.000, dia 5) e **Cadastrar gasto fixo** (Aluguel, R$ 2.000, dia 10) | O quadro avança para 2 de 3; os itens aparecem em **Recorrentes** |
| 5 | No Resumo, **Lançar todos** nas sugestões do mês | O topo mostra "Você ainda pode gastar R$ 4.000,00"; as sugestões não duplicam |
| 6 | Clicar no **Mozi** (notinha no canto inferior direito) e escrever `gastei 45 reais no almoço ontem` | Cartão "Entendi assim": *Almoço*, R$ 45,00, ontem, *Alimentação*, com a conferência ok. **Está certo, salvar** grava o lançamento |
| 7 | No Mozi: `almocei no shopping`, depois `60 reais` | Primeiro ele pergunta "Quanto foi?" (o app não inventa valor); a resposta completa o mesmo cartão |
| 8 | No Mozi, tocar no microfone e falar *"gastei 30 reais de uber hoje"* → **Pronto** | Mesmo resultado do chat, com a transcrição na conversa. Funciona em qualquer navegador que permita o microfone |
| 9 | **Limites**: R$ 50 em *Alimentação*; depois mais R$ 10 de almoço | Aviso de limite estourado ao salvar; barra vermelha |
| 10 | **Lançamentos**: clicar em *pendente* num gasto fixo | Vira *pago*; o Resumo mostra quanto falta pagar |
| 11 | **Lançamentos → CSV** e **PDF** | Baixam `mozicash_AAAA-MM.csv/.pdf` só com o mês escolhido |
| 12 | **Onde economizar** | Quanto dá para guardar por mês e no ano, o que isso muda (reserva de emergência, taxa de poupança) e os passos numerados. O mesmo resumo aparece no Resumo |
| 13 | Sair, depois **Entrar → Esqueci minha senha** | E-mail com link; ao abrir, a tela **Crie sua nova senha** e depois o app |
| 14 | Criar uma **segunda conta** numa janela anônima | Ela não vê nada da primeira |
| 15 | **Escanear nota** (cabeçalho ou *Nota fiscal* no Resumo) → no computador, arquivo ou webcam; no celular, câmera ou galeria | Itens listados com categoria, total por categoria e total da compra; ao salvar, um lançamento por categoria com o selo **Nota** |
| 16 | Clicar no selo **Nota** de um lançamento | Itens da nota; **Excluir nota e lançamentos** remove tudo que ela gerou |

Critérios de aceite completos: [docs/03-criterios-de-teste.md](docs/03-criterios-de-teste.md).

---

## 3. Testes automáticos

```bash
.venv/bin/pytest backend     # 125 testes do backend (não usam Supabase nem Gemini reais)
npm run lint                 # checagem de tipos do frontend
```

Incluem os testes de segurança (`backend/tests/test_security.py`), da troca entre modelos de IA (`backend/tests/test_ai_router.py`) e do assistente por voz/chat com a conferência dos dados (`backend/tests/test_assistant.py`).

---

## 4. Publicação (Vercel)

O site e a API ficam no mesmo projeto da Vercel (`mozicash`):

| Parte | Como roda |
|-------|-----------|
| Telas (React) | Build do Vite (`npm run build` → `dist/`), servido como site estático |
| API (FastAPI) | Função Python em [`api/index.py`](api/index.py); `/api/*` é encaminhado para ela ([`vercel.json`](vercel.json)) |
| Segurança HTTP | Cabeçalhos e CSP definidos em `vercel.json` |

**Deploy automático:** o projeto está ligado ao repositório `TiagoAlcan/MoziCash`.

- Push na **`main`** → publica em produção (https://mozicash.vercel.app).
- Push em outra branch → gera um *preview* com endereço próprio, protegido por login da Vercel.

**Variáveis de ambiente** (Vercel → Settings → Environment Variables, em *Production* e *Preview*):

| Variável | Obrigatória | Observação |
|----------|-------------|------------|
| `VITE_SUPABASE_URL` | sim | Project URL do Supabase |
| `VITE_SUPABASE_ANON_KEY` | sim | chave *publishable* |
| `GEMINI_API_KEY` | não | marque como **Sensitive** |
| `GEMINI_MODEL`, `GEMINI_LITE_MODEL`, `GEMINI_FLASH_RPM` | não | ver [seção 5](#5-ia-flash-e-flash-lite) |

Variáveis `VITE_*` entram no build: depois de mudar uma delas, faça um novo deploy.

**Depois de publicar**, no Supabase, em **Authentication → URL Configuration**:

- **Site URL:** `https://mozicash.vercel.app`
- **Redirect URLs:** `https://mozicash.vercel.app/**`, `http://localhost:5173/**` e `https://*-tiagos-projects-10eb03e0.vercel.app/**` (previews)

**Região:** a função roda em `iad1` (EUA), perto do Supabase (`us-east-1`). Se o Supabase estiver em São Paulo, troque `regions` no `vercel.json` para `gru1`.

**Deploy manual** (sem push), com a [CLI da Vercel](https://vercel.com/docs/cli):

```bash
npx vercel login
npx vercel link --project mozicash
npx vercel deploy           # preview
npx vercel deploy --prod    # produção
```

**Dependências Python:** a Vercel instala o `requirements.txt` da raiz, que tem versões exatas e hashes. Para atualizar, edite [`requirements.in`](requirements.in) e gere de novo:

```bash
uv pip compile requirements.in --python-version 3.12 --generate-hashes -o requirements.txt
```

---

## 5. IA: Flash e Flash Lite

> **Nota fiscal por foto** (`/api/receipts`): o Gemini lê a imagem e devolve os itens com uma categoria sugerida. O backend descarta linhas ilegíveis, troca categorias inválidas pelas regras locais, recalcula o total a partir dos itens e avisa se ele não bate com o total impresso. O usuário revisa antes de salvar. Essa função **depende da IA**: sem `GEMINI_API_KEY`, o botão explica que ela não está disponível. A foto não é armazenada. Tempo máximo da leitura: `RECEIPT_TIMEOUT_SECONDS` (padrão 25 s).

> **Voz** (`/api/assistant/voice`): o app grava o áudio (no máximo 30 s), converte para WAV mono 16 kHz e o Gemini transcreve e extrai o lançamento numa chamada só. Isso substituiu o reconhecimento de voz do navegador, que falhava com "network" fora do Chrome ou sem acesso ao serviço do Google. Tempo máximo: `VOICE_TIMEOUT_SECONDS` (padrão 20 s).

O app usa o Gemini para interpretar frases ("almoço 32 reais") e escrever as sugestões de economia. Para gastar pouco sem deixar de funcionar, ele alterna entre dois modelos:

1. **Volume baixo:** usa o **Gemini Flash** (melhor qualidade), até `GEMINI_FLASH_RPM` chamadas por minuto (padrão: 8).
2. **Acima disso:** usa o **Gemini Flash Lite**, mais barato e com limites de uso maiores.
3. **Se um modelo responder com cota esgotada (429) ou sobrecarga (503):** a mesma chamada é refeita no outro modelo, e o que falhou fica 60 s fora.
4. **Se os dois falharem, ou a IA estiver desligada:** o app usa as regras locais. Nada para de funcionar.

| Variável | Padrão |
|----------|--------|
| `GEMINI_MODEL` | `gemini-flash-latest` |
| `GEMINI_LITE_MODEL` | `gemini-flash-lite-latest` |
| `GEMINI_FLASH_RPM` | `8` (use `0` para usar só o Lite e gastar o mínimo) |

Os contadores ficam na memória de cada instância do servidor. Na Vercel, cada instância conta separadamente. Para ver qual modelo respondeu, procure por `Gemini respondeu com` nos logs da função.

O que é enviado à IA: a frase digitada/falada e totais agregados por categoria. Nunca a lista de lançamentos nem o e-mail.

---

## 6. Segurança

Revisão feita com base no OWASP Top 10 (2025). Resumo:

- **Isolamento entre usuários:** Row Level Security em todas as tabelas. A API repassa o token do próprio usuário ao Supabase; não existe chave *service_role* no projeto.
- **Entradas:** IDs validados como UUID; CSV exportado sem fórmulas (`=`, `+`, `-`, `@` viram texto); erros do banco não expõem detalhes internos.
- **Abuso:** limite por usuário nas rotas de IA (20/min para interpretar frases, 10/min para sugestões) e PDF (10/min), com resposta 429.
- **HTTP:** HTTPS obrigatório, CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; respostas da API com `Cache-Control: no-store`.
- **Dependências:** `npm audit` sem vulnerabilidades; Python com versões fixas e hashes.

> **CSP e `index.html`:** o script embutido no `index.html` (o que aplica o tema) é liberado na CSP pelo hash SHA-256. Se alterar esse script, recalcule o hash e atualize o `vercel.json`, ou o tema volta a piscar ao carregar.

---

## 7. Manual do usuário

- PDF: [docs/MoziCash-manual-do-usuario.pdf](docs/MoziCash-manual-do-usuario.pdf)
- Fonte editável: [docs/manual/manual.html](docs/manual/manual.html) (prints em `docs/manual/img/`)

Para gerar o PDF de novo depois de editar o HTML (precisa de Google Chrome ou Chromium e Python 3):

```bash
./scripts/build-manual.sh
```

---

## 8. Problemas comuns

| Sintoma | Solução |
|---------|---------|
| Tela de login diz que o Supabase não está configurado | Preencha o `.env` e **reinicie** o frontend |
| Link de confirmação do e-mail abre `localhost` ou dá erro | Ajuste *Site URL* e *Redirect URLs* no Supabase ([seção 4](#4-publicação-vercel)) |
| "Seu e-mail ainda não foi confirmado" | Use **Reenviar link de confirmação** na própria mensagem de erro |
| "Não foi possível conectar ao servidor" (local) | O backend não está rodando ([1.4](#14-instalar-e-rodar)) |
| "relation ... does not exist" | Rode o `supabase/schema.sql` ([1.2](#12-preparar-o-supabase-uma-vez-só-5-min)) |
| "Muitas solicitações seguidas" | Limite de uso por minuto; espere os segundos indicados |
| Push não atualizou o site | Só a `main` vai para produção; outras branches geram *preview* ([seção 4](#4-publicação-vercel)) |
| `No module named venv` / `pip` | `sudo apt install python3-venv python3-pip` |
| `Address already in use` | Porta 8000/5173 ocupada: `API_PORT=8001 ./scripts/dev.sh` |
| Microfone ou webcam bloqueados | Clique no cadeado ao lado do endereço do site e permita **Microfone**/**Câmera**; depois tente de novo |
| Voz não transcreve | A transcrição usa o Gemini: confira `GEMINI_API_KEY`. Sem ela, o app usa o reconhecimento do navegador (Chrome, Edge ou Safari) |

Mais casos em [docs/05-guia-de-configuracao.md](docs/05-guia-de-configuracao.md#12-problemas-comuns).

---

## 9. Documentação

| Documento | Conteúdo |
|-----------|----------|
| [docs/MoziCash-manual-do-usuario.pdf](docs/MoziCash-manual-do-usuario.pdf) | Manual do usuário, do primeiro acesso ao dia a dia |
| [docs/01-visao-do-produto.md](docs/01-visao-do-produto.md) | Problema, público, regras de negócio, requisitos |
| [docs/arquitetura.svg](docs/arquitetura.svg) | Desenho da arquitetura (o mesmo do início deste README) |
| [docs/02-arquitetura.md](docs/02-arquitetura.md) | Camadas, modelo de dados, fluxos e API |
| [docs/03-criterios-de-teste.md](docs/03-criterios-de-teste.md) | Casos de teste e critério de "pronto" da v1 |
| [docs/04-revisao-tecnica.md](docs/04-revisao-tecnica.md) | Revisão do código original e o que já foi corrigido |
| [docs/05-guia-de-configuracao.md](docs/05-guia-de-configuracao.md) | Guia detalhado: Supabase, Gemini, execução, publicação |
