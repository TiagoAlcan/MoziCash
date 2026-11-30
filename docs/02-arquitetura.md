# MoziCash — Arquitetura

> Estado do código na branch `feat/supabase-python-backend`. Para colocar para rodar, veja [05-guia-de-configuracao.md](05-guia-de-configuracao.md).

## 1. Visão geral

![Arquitetura do MoziCash](arquitetura.svg)

```
Navegador ─ React 19 + Tailwind 4 (Vite)
   │  1. login/sessão ─────────────────────────────►  Supabase Auth
   │  2. fetch('/api/...', Authorization: Bearer <token do usuário>)
   ▼
Backend Python ─ FastAPI (backend/app)          ── único servidor
   ├─ valida o token no Supabase Auth (/auth/v1/user, cache de 60 s)
   ├─ regras de negócio: resumo do mês, limites, recorrentes, insights
   ├─ IA opcional: Google Gemini (voz/chat → lançamento; dicas)
   ├─ relatórios: CSV e PDF (fpdf2)
   └─ banco: Supabase PostgREST (/rest/v1) usando o TOKEN DO USUÁRIO
                 │
                 ▼
        Supabase Postgres (RLS: cada usuário só vê as próprias linhas)

Produção: o mesmo FastAPI serve dist/ (frontend compilado).
Desenvolvimento: Vite :5173 faz proxy de /api → FastAPI :8000.
```

Decisões principais:

- **Um único backend, em Python.** O antigo gateway Node/Express e o servidor SQLite local foram removidos.
- **O backend acessa o banco com o token do próprio usuário** (e a chave pública), nunca com a chave `service_role`. Mesmo um bug no backend não consegue ler dados de outro usuário, porque o RLS do Postgres bloqueia.
- **Uma só fonte de verdade.** Não existe mais cópia em `localStorage` nem dados de demonstração automáticos.
- **Cálculos só no backend.** O frontend apenas exibe o resumo que recebe pronto.
- **Dinheiro em `numeric(12,2)`** no banco e `Decimal` no Python.

## 2. Estrutura de pastas

| Caminho | Papel |
|---------|-------|
| `supabase/schema.sql` | Tabelas, índices, triggers e políticas RLS (idempotente). |
| `backend/app/main.py` | Cria o app FastAPI, tratadores de erro, serve `dist/`. |
| `backend/app/config.py` | Lê o `.env`. |
| `backend/app/deps.py` | Autenticação (valida o JWT no Supabase) e injeção do banco. |
| `backend/app/db.py` | Cliente REST do Supabase (PostgREST) e a interface `Database`. |
| `backend/app/repository.py` | Consultas reutilizadas: lançamentos do mês, limites, recorrentes pendentes. |
| `backend/app/categories.py` | Categorias por tipo (fonte única, servida em `/api/meta`). |
| `backend/app/finance.py` | Resumo do mês, faixas de alerta, projeção (funções puras). |
| `backend/app/parser.py` | Interpretação de frases sem IA (valor, data, tipo, categoria). |
| `backend/app/ai.py` | Cliente Gemini; a resposta é sempre validada. |
| `backend/app/insights.py` | Regras de dicas de economia (funcionam sem IA). |
| `backend/app/exporting.py`, `formatting.py` | CSV e PDF. |
| `backend/app/routers/*` | Rotas HTTP. |
| `backend/tests/*` | Testes (pytest) com banco em memória. |
| `src/lib/supabase.ts` | Cliente Supabase do navegador (apenas login). |
| `src/services/api.ts` | Todas as chamadas ao backend. |
| `src/utils/audio.ts` | Grava a voz no app e converte para WAV 16 kHz (enviado a `/api/assistant/voice`). |
| `src/services/speech.ts` | Reconhecimento de voz do navegador (só quando a IA não está configurada). |
| `src/components/MoziAssistant.tsx` | Mozi: chat por voz/texto, cartão de confirmação e correções. |
| `src/App.tsx` | Sessão, mês selecionado, estado e ações. |
| `src/components/*` | Telas. |

## 3. Modelo de dados

```
recurring_items (id, user_id, type[income|fixed], title, description, amount,
                 category, day_of_month 1..31, active)
        │ 1
        │
        │ 0..n  (no máximo 1 por mês: índice único recurring_id + ref_month)
transactions    (id, user_id, type[income|fixed|variable], title, date, ref_month,
                 description, amount > 0, category, paid, recurring_id)

budgets         (user_id, category | '__total__', limit_amount)    PK (user_id, category)
user_settings   (user_id, currency, lang, theme)
```

- Título (1–80), descrição (1–500), valor (> 0) e categoria são obrigatórios também no banco (`CHECK`).
- `ref_month` é preenchido por trigger e garante que um recorrente seja lançado no máximo uma vez por mês.
- Excluir um recorrente **não** apaga os lançamentos já feitos (`on delete set null`).

## 4. Fluxos

**Recorrentes (sugerir → confirmar)**

1. O usuário cadastra receitas e gastos fixos recorrentes uma única vez: na aba *Recorrentes*, ou marcando *"Repete todo mês"* ao lançar.
2. `GET /api/recurring/pending?month=` lista os recorrentes ativos que ainda não têm lançamento naquele mês.
3. O painel mostra essas sugestões. O usuário ajusta valores se quiser e confirma (`POST /api/recurring/confirm`).
4. O lançamento recebe a data `dia_do_mês` (limitada ao último dia: dia 31 em fevereiro vira 28/29).

**Voz / chat**

1. Voz: o navegador transcreve (Web Speech API). Chat: o usuário digita.
2. `POST /api/assistant/parse {text, today}`: o parser local sempre roda; se houver chave, o Gemini também, e cada campo devolvido por ele é validado.
3. O resultado preenche o formulário. Campos não identificados ficam vazios e destacados, sem valor inventado. A descrição recebe a frase original.
4. O usuário revisa e salva. Nada é salvo automaticamente.

**Alerta de limite ao salvar**

`POST/PUT /api/transactions` devolve `budget_alert` quando o lançamento faz a categoria (ou o teto global) cruzar 75% ou 100%. O frontend mostra o aviso na hora.

## 5. API (todas as rotas, exceto `/api/health` e `/api/meta`, exigem `Authorization: Bearer <token>`)

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/health` | Status (Supabase configurado? IA ativa?) |
| GET | `/api/meta` | Categorias por tipo, chave do teto global |
| GET/PUT | `/api/settings` | Moeda, idioma, tema |
| GET | `/api/transactions?month=AAAA-MM` | Lançamentos do mês |
| POST | `/api/transactions` | Cria (opcional `make_recurring`) → `{transaction, recurring, budget_alert}` |
| PUT | `/api/transactions/{id}` | Edita |
| PATCH | `/api/transactions/{id}/paid` | Marca gasto fixo como pago/pendente |
| DELETE | `/api/transactions/{id}` | Exclui |
| GET/POST | `/api/recurring` | Lista / cria recorrente |
| PUT/DELETE | `/api/recurring/{id}` | Edita (inclui pausar) / exclui |
| GET | `/api/recurring/pending?month=` | Sugestões do mês |
| POST | `/api/recurring/confirm` | `{month, items:[{id, amount?}]}` (vazio = todos) |
| GET/PUT | `/api/budgets` | Lista / define limite |
| DELETE | `/api/budgets/{categoria}` | Remove limite |
| GET | `/api/summary?month=&today=` | KPIs, série diária, categorias, limites, projeção |
| GET | `/api/insights?month=&today=&lang=&currency=` | Dicas (IA ou regras) + economia potencial |
| POST | `/api/assistant/parse` | Frase → lançamento para revisão |
| GET | `/api/export/csv?month=&lang=` | CSV do mês |
| GET | `/api/export/pdf?month=&lang=&currency=` | PDF do mês |

Erros sempre retornam `{"detail": "mensagem em português"}`. Códigos: 401 (sessão inválida), 403 (bloqueado pelo RLS), 404, 409 (duplicado), 422 (validação), 502/503 (Supabase indisponível).

Documentação interativa gerada automaticamente: `http://localhost:8000/docs`.
