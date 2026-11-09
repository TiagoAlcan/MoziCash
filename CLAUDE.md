# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

MoziCash: app de finanças pessoais ("quanto ainda posso gastar este mês?"). Frontend React 19 + Tailwind 4 (Vite), API Python/FastAPI, Supabase (Postgres + Auth), Gemini opcional, hospedado na Vercel. Código, mensagens de erro, commits e docs são em **português (pt-BR)**.

## Comandos

```bash
# Setup (uma vez)
python3 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt
npm install
cp .env.example .env    # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (obrigatórios), GEMINI_API_KEY (opcional)

# Desenvolvimento: backend :8000 + Vite :5173 (proxy /api → backend)
./scripts/dev.sh                                              # API_PORT=8001 se a 8000 estiver ocupada
.venv/bin/uvicorn backend.app.main:app --reload --port 8000   # só o backend; docs em /docs

# Testes (backend) — não tocam Supabase nem Gemini reais
.venv/bin/pytest backend
.venv/bin/pytest backend/tests/test_api.py::nome_do_teste    # um teste
.venv/bin/pytest backend -k budget                            # por nome

# Frontend
npm run lint     # tsc --noEmit (é a única checagem; não há ESLint nem testes de frontend)
npm run build    # → dist/

# Manual do usuário (HTML → PDF, precisa de Chrome/Chromium)
./scripts/build-manual.sh
```

## Arquitetura

- **Fluxo:** o navegador faz login direto no Supabase Auth (`src/lib/supabase.ts`, só para auth). Todo o resto passa por `fetch('/api/...')` em `src/services/api.ts` com `Authorization: Bearer <token do usuário>`. O FastAPI valida o token em `/auth/v1/user` (cache de 60 s, `backend/app/deps.py`) e acessa o Postgres via PostgREST **com o token do próprio usuário + chave publishable**. Não existe chave `service_role` no projeto: o isolamento entre usuários é garantido pelo RLS em `supabase/schema.sql`. Não introduza a service_role.
- **Cálculos só no backend.** `finance.py` (resumo do mês, faixas de alerta 75%/100%, projeção) e `insights.py` são funções puras; o frontend apenas exibe o que recebe. Dinheiro é `numeric(12,2)` no banco e `Decimal` no Python.
- **Camada de dados:** `db.py` define o `Protocol` `Database` (`select/insert/upsert/update/delete` com filtros estilo PostgREST, ex. `("date", "gte.2026-01-01")`). `repository.py` tem as consultas reutilizadas. Os testes substituem o banco por `FakeDatabase` em `backend/tests/conftest.py` (imita PostgREST, incluindo o 409 de recorrente duplicado no mês) via `app.dependency_overrides` de `get_db` e `get_current_user`. Se usar um operador PostgREST novo, implemente-o também em `_matches` do conftest.
- **Recorrentes:** `recurring_items` gera no máximo um lançamento por mês (índice único `recurring_id + ref_month`; `ref_month` é preenchido por trigger). Fluxo sugerir → confirmar: `/api/recurring/pending` e `/api/recurring/confirm`. Dia 31 é limitado ao último dia do mês.
- **Voz/chat → lançamento:** `/api/assistant/parse` sempre roda o parser local (`parser.py`); com chave Gemini, `ai.py` também roda e cada campo devolvido é validado. Campos não identificados ficam vazios (nunca inventar valor). Nada é salvo automaticamente.
- **IA (`ai.py`, `ModelRouter`):** usa Gemini Flash até `GEMINI_FLASH_RPM` chamadas/min, depois Flash Lite; em 429/503 refaz no outro modelo e deixa o que falhou 60 s fora; se ambos falharem, cai nas regras locais. Contadores em memória por instância. À IA só vão a frase e totais agregados por categoria — nunca a lista de lançamentos nem o e-mail.
- **Rate limit** por usuário (`deps.rate_limit`, em memória) nas rotas de IA e PDF → 429.
- **Erros** da API sempre `{"detail": "mensagem em português"}`; erros do banco não vazam detalhes internos.
- **Categorias** têm fonte única em `backend/app/categories.py`, servidas por `/api/meta`. Textos da UI ficam em `src/services/i18n.ts`.
- **Schema:** `supabase/schema.sql` é idempotente e aplicado manualmente no SQL Editor do Supabase (não há sistema de migrações). Mantenha-o re-executável.

## Deploy (Vercel)

- Push na `main` → produção (https://mozicash.vercel.app); outras branches → preview.
- `vercel.json`: `/api/*` é reescrito para a função `api/index.py` (que só importa `backend.app.main:app`); o resto vai para `dist/index.html`. Em execução fora da Vercel, o próprio FastAPI serve `dist/` se existir.
- **Dependências Python:** a Vercel instala o `requirements.txt` da **raiz** (versões fixas com hashes). Edite `requirements.in` e regenere:
  `uv pip compile requirements.in --python-version 3.12 --generate-hashes -o requirements.txt`.
  `backend/requirements.txt` apenas inclui o da raiz + pytest.
- **CSP:** o script inline do `index.html` (tema) é liberado por hash SHA-256 no `vercel.json`. Alterou o script → recalcule o hash e atualize o `vercel.json`. A CSP também fixa o domínio do Supabase em `connect-src`.
- Variáveis `VITE_*` entram no build: mudar exige novo deploy.

## Documentação

`docs/01..05-*.md` (visão do produto, arquitetura com tabela completa de rotas, critérios de teste, revisão técnica, guia de configuração). Ao mudar comportamento visível, atualize o README/docs correspondentes.
