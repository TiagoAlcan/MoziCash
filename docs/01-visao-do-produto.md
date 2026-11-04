# MoziCash — Visão do Produto (v1)

> Documento de referência do **o quê** e **por quê** da primeira versão.
> Para o **como** (arquitetura atual) veja [02-arquitetura.md](02-arquitetura.md); para a validação veja [03-criterios-de-teste.md](03-criterios-de-teste.md); para o estado real do código frente a este documento veja [04-revisao-tecnica.md](04-revisao-tecnica.md).

---

## 1. Problema que o aplicativo resolve

A maioria das pessoas não perde o controle financeiro por falta de renda, e sim por falta de **visibilidade** e de **disciplina de registro**. O MoziCash ataca quatro dores concretas:

| # | Dor | Consequência | Como o MoziCash resolve |
|---|-----|--------------|-------------------------|
| 1 | **Registrar gasto dá trabalho.** Abrir planilha/app e preencher 5 campos no momento da compra é chato. | O registro é adiado e pequenos gastos variáveis ("gastos fantasmas": café, app de entrega, corrida) somem. | Entrada por **voz** e **chat** em linguagem natural ("gastei 45 no almoço hoje") que já preenche os campos. |
| 2 | **Não separa o que é compromisso do que é escolha.** | A pessoa não sabe quanto da renda já está comprometido (aluguel, plano de saúde, internet) e quanto sobra de verdade para gastar. | Classificação obrigatória **Receita / Gasto Fixo / Gasto Variável** e o indicador de **Saldo Livre**. |
| 3 | **Só descobre o estouro no fim do mês.** | Ação corretiva tardia, cartão de crédito no limite, uso de cheque especial. | **Limites de orçamento por categoria** definidos pelo usuário, com alertas progressivos (atenção / estouro). |
| 4 | **Vê números, mas não sabe o que fazer com eles.** | Relatório vira "foto do problema", sem mudança de comportamento. | **Insights de economia** baseados nos hábitos reais do usuário + exportação PDF/CSV para controle externo. |

**Proposta de valor em uma frase:** *registrar um gasto em 5 segundos e saber, a qualquer momento do mês, quanto ainda se pode gastar sem se endividar.*

---

## 2. Público principal

**Persona primária — "Assalariado(a) com rotina corrida"**
- 22–45 anos, renda mensal previsível (CLT ou pró-labore), mora sozinho(a) ou em casal.
- Usa o celular para tudo, tem pouca paciência para planilhas.
- Já tentou controlar gastos e desistiu por cansaço de registrar.
- Objetivo: parar de "chegar no fim do mês sem saber para onde o dinheiro foi" e começar uma reserva de emergência.

**Persona secundária — "Autônomo(a) / PJ / freelancer"**
- Renda variável, várias entradas no mês.
- Precisa exportar relatórios (CSV/PDF) para contador ou para a própria planilha.

**Fora do escopo da v1:** empresas, controle de investimentos, contas conjuntas multiusuário, integração bancária (Open Finance).

---

## 3. Conceitos e regras de negócio

| Conceito | Definição |
|----------|-----------|
| **Lançamento** | Qualquer registro financeiro. Tem sempre um **tipo**: `receita`, `fixo` ou `variavel`. |
| **Receita** | Dinheiro que entra (salário, freelance, rendimentos). |
| **Gasto fixo** | Despesa recorrente, de valor previsível, que ocorre todo mês (aluguel, condomínio, plano de saúde, internet, mensalidades, assinaturas). |
| **Gasto variável** | Despesa do dia a dia, de valor e frequência variáveis (mercado, restaurante, combustível, lazer, farmácia). |
| **Saldo do mês** | `Receitas − (Fixos + Variáveis)` dentro do mês selecionado. |
| **Saldo livre** | `Receitas − Fixos` — quanto existe para gastos variáveis antes de qualquer gasto do dia a dia. |
| **Taxa de poupança** | `Saldo do mês ÷ Receitas × 100`. Pode ser **negativa** (deve ser exibida como tal, não truncada em 0). |
| **Limite de orçamento** | Teto mensal, em valor, definido pelo usuário para uma categoria (e opcionalmente um teto global). |
| **Faixas de alerta** | 🟢 < 75% do limite · 🟡 75%–99,99% (atenção) · 🔴 ≥ 100% (estourado, mostra o excedente). |

**Regra de mês de competência:** todo cálculo (saldos, gráficos, alertas, relatório) usa **somente os lançamentos do mês selecionado** pela `data` do lançamento.

---

## 4. Requisitos funcionais

Cada lançamento, independentemente do canal de entrada, **deve solicitar os cinco campos**:

| Campo | Obrigatório | Regra |
|-------|-------------|-------|
| **Título** | Sim | Texto curto, 1–80 caracteres. |
| **Data** | Sim | Data válida (AAAA-MM-DD), no fuso horário **local** do usuário. Padrão: hoje. |
| **Descrição** | Sim (decisão do produto) | Texto livre, 1–500 caracteres. Na entrada por voz/chat é preenchida com a frase original. |
| **Valor** | Sim | Número > 0, até 2 casas decimais. Sinal é dado pelo tipo, nunca digitado. |
| **Categoria** | Sim | Uma das categorias **válidas para o tipo** (ver RF-05). |

> Além dos 5 campos, todo lançamento tem um **Tipo** (receita/fixo/variável), que pode vir pré-selecionado conforme a tela de origem.

### RF-01 — Cadastro da receita mensal
- O usuário cadastra uma ou mais receitas no mês (ex.: salário + freelance).
- No primeiro acesso de um mês sem receita, o app sugere cadastrar a receita principal.
- Receitas que se repetem são cadastradas **uma única vez** como recorrentes (valor, dia do recebimento); a cada mês o app as **sugere** e o usuário confirma, podendo ajustar o valor. Nada é lançado sem confirmação.
- Cadastrar/editar uma receita **nunca** sobrescreve outra receita existente.

### RF-02 — Registro de gastos fixos
- Cadastro com os 5 campos + **dia de vencimento**.
- Gastos fixos que se repetem são cadastrados **uma única vez** como recorrentes e sugeridos todo mês para confirmação (mesma regra das receitas).
- Status **Pago / Pendente** no mês corrente.
- Os fixos entram no cálculo do Saldo Livre mesmo enquanto pendentes (são compromisso).

### RF-03 — Registro de gastos variáveis
- Cadastro com os 5 campos, categorizado.
- Entrada pelos três canais: manual, chat e voz (RF-09).

### RF-04 — Edição e exclusão
- Qualquer lançamento pode ser editado ou excluído; exclusão pede confirmação.

### RF-05 — Categorias
- Categorias padrão **separadas por tipo**:
  - Receita: Salário, Freelance, Rendimentos, Outros ganhos.
  - Fixo: Moradia, Contas de consumo, Internet & telefonia, Saúde/convênio, Educação, Assinaturas, Transporte fixo, Outros fixos.
  - Variável: Alimentação, Supermercado, Transporte & combustível, Lazer, Compras, Farmácia & saúde, Imprevistos, Outros.
- O formulário mostra apenas as categorias do tipo escolhido.
- (Desejável v1.1) Categorias personalizadas.

### RF-06 — Análise mensal com gráficos
- Seletor de mês (padrão: mês atual).
- KPIs: Receita total, Fixos, Variáveis, Saldo do mês, Saldo livre, Taxa de poupança, Gasto variável médio por dia, Projeção de fechamento do mês.
- Gráficos:
  - **Evolução diária acumulada** de receitas × despesas no mês (eixo X com o número real de dias do mês).
  - **Distribuição de despesas por categoria** (rosca ou barras), com valor e %.
  - **Fixos × Variáveis × Saldo** em relação à receita.
  - (Desejável) Comparativo dos últimos 6 meses.
- Todos os gráficos reagem ao mês selecionado e às edições sem recarregar a página.

### RF-07 — Insights de economia
- Gerados a partir dos dados do **mês selecionado** (e, quando houver, dos meses anteriores para tendência).
- Regras mínimas (funcionam sem IA): regra 50/30/20, categoria de maior peso, crescimento de categoria vs. mês anterior, gastos pequenos frequentes, assinaturas, limite próximo de estourar.
- Cada insight traz: título, explicação com os números do usuário, ação sugerida e **economia mensal estimada**.
- Quando a IA está disponível, ela enriquece o texto; quando não está, as regras continuam funcionando.
- O app deve indicar se o insight veio de IA ou de regra.

### RF-08 — Exportação PDF e CSV
- Exporta **o mês selecionado** (opcionalmente um intervalo de datas).
- **CSV**: UTF‑8 com BOM, separador `;`, decimal com vírgula quando idioma = PT, colunas `Data; Tipo; Categoria; Título; Descrição; Valor`.
- **PDF**: cabeçalho com período, KPIs, totais por categoria, situação dos limites e extrato ordenado por data.
- Nome do arquivo: `mozicash_AAAA-MM.csv` / `.pdf`.

### RF-09 — Entrada por voz e chat
- **Chat:** o usuário escreve uma frase livre; o sistema extrai os 5 campos + tipo.
- **Voz:** o usuário fala; o sistema transcreve e aplica a mesma extração.
- O resultado **sempre** abre em uma tela de revisão com os 5 campos editáveis antes de salvar (nada é salvo sem confirmação).
- Campos que o sistema não conseguiu identificar ficam **vazios e destacados**, nunca preenchidos com valor inventado.
- Suporte a expressões de data relativas: "hoje", "ontem", "anteontem", "dia 15", "sexta passada".
- Suporte a valores em formato brasileiro: "45 reais", "R$ 1.250,90", "32 e 50".
- Se o navegador não suportar voz, o app informa e oferece o chat.

### RF-10 — Limites de orçamento e alertas
- O usuário define limite mensal por categoria (e opcionalmente um teto global de despesas).
- Barra de progresso por limite com as faixas da seção 3.
- Alerta visual ao **salvar** um lançamento que faça a categoria cruzar 75% ou 100%.
- Resumo dos limites estourados/em atenção no painel principal.
- Remover um limite deve ser possível.

### RF-11 — Dark mode
- Tema escuro como padrão, com opção de tema claro.
- A preferência é lembrada entre sessões e, na primeira visita, segue a preferência do sistema operacional.
- Contraste mínimo WCAG AA (4,5:1 para texto) **nos dois temas**.

### RF-12 — Preferências
- Moeda de exibição (BRL padrão) e idioma (PT padrão), persistidos.
- Trocar a moeda altera **apenas a formatação** (a v1 não faz conversão cambial) — isso deve estar explícito na interface.

---

## 5. Requisitos não funcionais

| ID | Requisito |
|----|-----------|
| RNF-01 | **Privacidade:** dados financeiros ficam no dispositivo/servidor do usuário; para IA, envia-se apenas o mínimo necessário (texto da frase ou agregados por categoria). |
| RNF-02 | **Resiliência:** sem chave de IA ou sem internet, manual + regras de insights continuam funcionando. |
| RNF-03 | **Fonte única de verdade:** um único armazenamento autoritativo; nenhum caminho de fallback pode apagar ou divergir dos dados. |
| RNF-04 | **Precisão monetária:** valores armazenados em centavos (inteiros) ou decimal; nunca somar floats para exibição de totais. |
| RNF-05 | **Fuso horário:** datas sempre no fuso local do usuário. |
| RNF-06 | **Responsividade:** usável em tela de 360 px de largura. |
| RNF-07 | **Desempenho:** registro manual salvo em < 1 s; extração por IA com resposta ou fallback em < 8 s. |
| RNF-08 | **Acessibilidade:** navegação por teclado, rótulos em todos os campos, foco visível. |
