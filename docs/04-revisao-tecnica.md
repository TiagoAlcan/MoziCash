# MoziCash — Revisão técnica do código (v1 scaffold)

> Revisão do commit `1f04be6` contra [01-visao-do-produto.md](01-visao-do-produto.md). Data: 04/11/2026.
> Escopo: somente leitura do código, nada foi alterado. O app **não foi executado** (sem `node_modules`); os achados vêm da leitura do código.

## 0. Situação após a implementação (branch `feat/supabase-python-backend`)

Decisões do dono do produto: banco **Supabase** com login por e-mail; descrição **obrigatória**; receitas e gastos fixos **recorrentes cadastrados uma vez e sugeridos todo mês para confirmação**; **um único backend em Python** (FastAPI), mantendo a interface React; IA **Google Gemini** (opcional).

| Item | Situação |
|------|----------|
| B1 Meses misturados | ✅ Corrigido. Tudo é buscado por mês no backend; gráfico usa a série diária do mês com o nº real de dias. |
| B2 Receita sobrescreve outra | ✅ Corrigido. Cada lançamento tem id próprio; receitas recorrentes têm cadastro separado. |
| B3 Seed apaga o banco | ✅ Removido (não existe mais seed nem dados fictícios automáticos). |
| B4 Duas fontes de verdade | ✅ Removido o `localStorage`; erro de rede vira mensagem para o usuário. |
| B5 Heurística imprecisa | ✅ Reescrita e testada: ignora datas ao procurar o valor, entende "R$ 1.250,90", "32 e 50", "ontem", "dia 15", dias da semana; **não inventa valor**. |
| B6 Fuso horário | ✅ O navegador envia a data local; o servidor não usa UTC para "hoje". |
| B7 Modo claro ilegível | ✅ Corrigido. Os componentes usam tokens de tema (`bg-surface`, `text-fg`, `border-ink/10`…); no claro, os tons de destaque são escurecidos para manter o contraste. Segue a preferência do sistema na primeira visita, sem "piscar". Validado por capturas de tela nos dois temas. |
| B8 Timeout da IA | ✅ 10 s configurável; a interface informa se veio da IA ou das regras. |
| Taxa de poupança negativa, média diária de mês passado, floats | ✅ Corrigidos (cálculo em `Decimal` no backend). |
| CSV PT-BR, PDF | ✅ CSV com `;` e vírgula decimal; PDF real gerado no servidor (texto não é interpretado como HTML). |
| Fixos: vencimento, pago/pendente, recorrência | ✅ |
| Limites: teto global, remoção, alerta ao salvar, limite sem gasto visível | ✅ |
| Preferências persistidas | ✅ Na tabela `user_settings`. |
| Código morto, banco no git, nome do pacote, README | ✅ |
| Testes | ✅ 55 testes do backend; integração validada contra PostgreSQL + PostgREST reais (RLS incluído). |

Ainda não validado: o fluxo completo com um projeto Supabase real e com uma chave Gemini real, porque dependem das suas contas. Siga [05-guia-de-configuracao.md](05-guia-de-configuracao.md).

---

## 1. Veredito

A base cobre **todas as funcionalidades pedidas na superfície**: receita, fixos, variáveis, voz, chat, gráficos, insights, limites, exportação e tema escuro. O visual é caprichado.
Mas há **erros de lógica que fazem os números ficarem errados** assim que existe mais de um mês de dados, além de dois riscos de **perda de dados**. Para um app de finanças, número errado é bloqueante. O que mais pesa:

1. Dashboard, gráficos, exportações e insights misturam lançamentos de **todos os meses**, enquanto os KPIs usam só o mês selecionado.
2. Salvar a “receita mensal” **sobrescreve qualquer receita** do mês (ex.: apaga o freelance).
3. O fallback de dados pode chamar `/api/seed`, que **apaga o banco inteiro** e coloca dados fictícios.
4. Duas fontes de verdade (SQLite + localStorage) que divergem silenciosamente.

## 2. Requisitos × implementação

| Requisito | Situação | Observação |
|-----------|----------|------------|
| RF-01 Receita mensal | ⚠️ Parcial | Existe, mas sobrescreve outras receitas (B2). Não tem recorrência. |
| RF-02 Gastos fixos | ⚠️ Parcial | Só um “tipo”. Faltam vencimento, recorrência e pago/pendente (estava no plano do AI Studio, não foi feito). |
| RF-03 Gastos variáveis | ✅ | |
| 5 campos em todo input | ✅ / ⚠️ | Formulário tem os 5 + tipo. Descrição é opcional (definir regra). |
| RF-05 Categorias | ⚠️ | Lista única para todos os tipos (dá para lançar “Salário” como gasto variável). |
| RF-06 Gráficos | ❌ Incorreto | Linha do tempo soma dias de meses diferentes e usa 31 dias fixos (B1). Faltam projeção de fechamento e saldo livre como KPI. |
| RF-07 Insights | ⚠️ | Funciona com regras e Gemini. Recebe transações de todos os meses; timeout de 3 s faz quase sempre cair na regra. |
| RF-08 PDF/CSV | ⚠️ | CSV e PDF exportam **todas** as transações com o nome do mês (B1). Decimal com ponto quebra o Excel PT‑BR. PDF é via “imprimir”. |
| RF-09 Voz/Chat | ⚠️ | Fluxo de revisão antes de salvar ✅. Fallback inventa valor R$ 50 e pega o primeiro número da frase (B5). Voz só em Chrome/Edge. |
| RF-10 Limites | ⚠️ | Por categoria ✅, faixas 75%/100% ✅. Sem teto global, sem remoção na interface, sem alerta no momento do salvamento; limite sem gasto não aparece. |
| RF-11 Dark mode | ⚠️ | Escuro funciona. **Modo claro quebrado**: componentes têm cores escuras fixas e há 0 classes `dark:` (textos `text-white` em fundo claro). Preferência não persiste. |
| RF-12 Preferências | ⚠️ | Moeda/idioma não persistem; trocar moeda só reformata (correto, mas sem aviso). |

## 3. Bugs e riscos (por prioridade)

### 🔴 Bloqueantes

**B1 — Dados de todos os meses misturados.**
`App.refreshData` chama `StorageService.getTransactions()` **sem mês** (`src/App.tsx:70`), mas `getSummary(selectedMonth)` filtra pelo mês. Consequências:
- `AnalyticsCharts` soma lançamentos pelo *dia do mês* sem olhar o mês: 05/10 e 05/11 caem no mesmo ponto.
- CSV/PDF (`App.tsx:136-140`) exportam tudo, com nome de arquivo e cabeçalho do mês selecionado — o PDF mostra KPIs de um mês e extrato de todos.
- Insights recebem transações de todos os meses.
- “Últimos lançamentos” faz `slice(0, 6)` antes de filtrar o mês, podendo mostrar menos itens.
*Correção:* buscar a lista já filtrada pelo mês e usar a mesma lista para tudo.

**B2 — Receita “mensal” apaga outras receitas.**
`handleSaveRecurringIncome` (`App.tsx:96`) pega a **primeira receita qualquer** do mês e reutiliza o id dela; como o backend faz `INSERT OR REPLACE`, o freelance é substituído pelo salário. *Correção:* receita recorrente com id/flag próprio, ou sempre criar nova.

**B3 — Fallback pode apagar o banco.**
`getTransactions` → se a chamada falha (ex.: Python ainda inicializando, timeout de 3 s) e o localStorage está vazio → `seedDefaultData()` → `POST /api/py/seed`, que executa `DELETE FROM transactions; DELETE FROM budgets`. Num primeiro acesso em outro navegador ou após limpar cache, os dados reais podem ser apagados. Além disso, o usuário novo já começa com dados fictícios misturados. *Correção:* seed só por ação explícita e só em modo demo; remover o seed automático.

**B4 — Duas fontes de verdade.**
Se o POST ao Python falha, o lançamento vai só para o localStorage. Na próxima leitura com o Python online, o cache local é **sobrescrito** pela lista do servidor e o lançamento some. Exclusão remota com erro é ignorada (retorna `true`). *Correção:* escolher um armazenamento autoritativo; se o servidor falhar, mostrar erro (ou fila offline explícita com sincronização).

### 🟠 Altos

**B5 — Extração heurística imprecisa** (`server.ts`, fallback do parse):
- Valor = primeiro número da frase: “dia 15 gastei 40” → 15.
- Sem número → **valor inventado de 50**.
- “R$ 1.250,90” → 1.25 (regex não trata separador de milhar).
- Data sempre “hoje” (ignora “ontem”).
- Categorias devolvidas não batem com as categorias do tipo; título é a frase cortada.

**B6 — Fuso horário.** `new Date().toISOString().split('T')[0]` (formulário e servidor) usa UTC: no Brasil, após 21h a data padrão vira o dia seguinte e o mês atual pode virar o próximo no último dia.

**B7 — Modo claro ilegível** (ver RF-11).

**B8 — Timeout da IA de 3 s.** Chamadas a LLM costumam passar disso; na prática o app vai quase sempre usar a heurística sem avisar o usuário. Sugerido 8–10 s com indicação de origem. Confirmar também o nome do modelo (`gemini-3.8-flash`) na documentação da Google.

### 🟡 Médios

- **Taxa de poupança truncada em 0** quando o saldo é negativo — esconde o problema que o app quer mostrar (`storageService.ts`, `backend/server.py`).
- **Média diária** (`TipsAndObservations`) divide pelo dia de hoje mesmo olhando um mês passado.
- **Floats para dinheiro** (`REAL` no SQLite, somas em JS). Usar centavos inteiros.
- **CSV**: separador `;` mas decimal com ponto e sem sinal para despesas.
- **PDF**: interpola título/categoria sem escapar HTML em `document.write` (XSS refletido do próprio usuário; baixo risco hoje, alto se houver compartilhamento).
- **Seed do Python** fixado em outubro/2026; seed do front usa o mês atual — conjuntos diferentes.
- **Lógica de negócio duplicada**: resumo calculado no front e no Python (`/api/summary` não é usado).
- **Prompt da IA** interpola o texto do usuário sem delimitação — validar a saída (tipo/categoria/valor) no servidor.

### ⚪ Higiene

- `backend/mozicash.db` está **versionado no git** — adicionar ao `.gitignore`.
- Código morto: `src/types/finance.ts`, `src/data/mockData.ts`, `src/utils/formatters.ts`, `src/components/Navbar.tsx` (modelo paralelo em português — confunde quem chega).
- `package.json` com `"name": "react-example"`; `README.md` foi apagado.
- `AiInsightsModal` é uma aba, não um modal (nome engana).
- Tabela `settings` criada e nunca usada.
- Sem testes automatizados, sem autenticação, CORS `*` no Python (ok enquanto local).

## 4. Decisões que dependem do dono do produto

1. **Onde ficam os dados na v1?** (a) só no navegador (localStorage/IndexedDB, sem servidor Python), (b) servidor com SQLite, ou (c) nuvem com login. Hoje há as duas primeiras ao mesmo tempo — é a origem de B3/B4.
2. **Descrição é obrigatória?** O pedido lista os 5 campos; recomendo obrigatória, mas preenchida automaticamente na voz/chat.
3. **Gasto fixo recorrente**: gerar automaticamente todo mês ou apenas sugerir para confirmação? Recomendo sugerir.
4. **Precisa de dois backends (Node + Python)?** Para a v1, um único backend Node com SQLite simplifica deploy e elimina o proxy.
5. **Multi‑moeda**: manter só formatação ou remover da v1 para evitar a impressão de conversão.

## 5. Plano de correção sugerido (ordem)

| Fase | Itens | Por quê |
|------|-------|---------|
| 1 — Integridade | B3, B4, B2, decisão 1 | Não pode haver perda de dados. |
| 2 — Números corretos | B1, B6, taxa negativa, média diária, centavos | Confiança nos números. |
| 3 — Entrada | B5, B8, categorias por tipo, validação da saída da IA | Diferencial do produto. |
| 4 — Requisitos faltantes | Fixos (vencimento/recorrência/pago), teto global, remoção de limite, alerta ao salvar, projeção do mês, persistência de preferências | Fecha RF-02, RF-06, RF-10, RF-12. |
| 5 — UI/UX | Modo claro, CSV PT‑BR, escape no PDF | Fecha RF-08 e RF-11. |
| 6 — Qualidade | Limpar código morto, `.gitignore` do DB, README, testes de [03-criterios-de-teste.md](03-criterios-de-teste.md) | Manutenção. |
