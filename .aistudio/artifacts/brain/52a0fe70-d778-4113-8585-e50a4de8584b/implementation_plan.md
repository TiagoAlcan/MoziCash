# Gestor Financeiro Inteligente & Controle de Despesas

Plano de arquitetura, experiência e validação para a primeira versão do aplicativo de gestão financeira pessoal e controle de gastos com suporte a entradas via chat e comando de voz, relatórios analíticos, limites orçamentários e inteligência de economia.

---

## Decisões Confirmadas com o Usuário

> [!IMPORTANT]
> - **Moeda & Localização**: Sistema multi-moeda configurável (com suporte nativo a Real Brasileiro `R$ - BRL`, Dólar `US$ - USD`, Euro `€ - EUR`, etc., e formatação de datas localizada).
> - **Entrada por Voz e Chat**: Assistente inteligente conversacional com captura de áudio via microfone / Web Speech e chat em linguagem natural, acoplado ao modelo Gemini para desestruturar e extrair automaticamente todos os campos obrigatórios (*Título, Data, Descrição, Valor, Categoria e Tipo*).
> - **Design & Estilo Dark Mode**: Interface minimalista executiva em tons monocromáticos escuros (fundo zinc/slate profundo `#090a0f`, superfícies `#12141c`, bordas refinadas de 1px `#232736`), tipografia sans contemporânea com numerais tabulares e acentos azul neon/ciano executivo (`#38bdf8` / `#0284c7`), sem badges de pílula estáticos.

---

## 1. Problema que o Aplicativo Resolve

Muitas pessoas e profissionais enfrentam dificuldades contínuas em manter a saúde financeira devido a três gargalos centrais:
1. **Atrito de Registro no Momento do Gasto**: Preencher formulários manuais extensos e repetitivos no dia a dia desestimula a disciplina financeira. Ao adiar o registro, esquecem-se de pequenas despesas variáveis que drenam o orçamento ("gastos fantasmas").
2. **Falta de Clareza entre Gastos Fixos e Variáveis**: Dificuldade em visualizar quanto da receita mensal já está comprometida com obrigações essenciais (aluguel, condomínio, internet, mensalidades) versus o saldo discricionário para despesas variáveis (alimentação, lazer, transporte, compras).
3. **Visão Passiva vs. Ação Proativa**: Aplicativos comuns apenas mostram o saldo após o dano ter sido causado. O usuário precisa de alertas preventivos de limite de orçamento por categoria antes de estourar a meta e de diagnósticos analíticos com recomendações práticas para economizar dinheiro baseadas no seu perfil real.

---

## 2. Público Principal

O aplicativo foi desenhado para:
- **Profissionais e Autônomos/PJ**: Que necessitam de controle rigoroso de receitas periódicas ou variáveis, precisam categorizar despesas e exportar relatórios periódicos em PDF ou CSV para controle pessoal e contábil.
- **Indivíduos e Famílias com Rotina Ágil**: Pessoas que não têm tempo para preencher planilhas manuais complexas no computador e preferem registrar um cafezinho, corrida por aplicativo ou conta paga em segundos, falando pelo microfone ou digitando uma frase rápida no chat (ex.: *"Paguei 45 reais no almoço de hoje no restaurante executivo"*).
- **Pessoas em Busca de Equilíbrio Financeiro**: Usuários focados em criar uma reserva de emergência, eliminar dívidas ou otimizar seu custo de vida através de limites de teto de gastos e metas de economia orientadas por IA.

---

## 3. Requisitos Funcionais

### 3.1. Gestão de Receita Mensal
- Cadastro de fontes de receita mensal (salário fixo, rendimentos, freelances, pró-labore).
- Comparativo em tempo real: **Receita Total** vs. **Total Comprometido (Fixos)** vs. **Total Gasto (Variáveis)** vs. **Saldo Livre Atual**.

### 3.2. Registro e Categorização de Gastos Fixos
- Cadastro com periodicidade e data de vencimento/pagamento.
- Categorias dedicadas (Moradia, Contas de Consumo, Assinaturas, Educação, Saúde).
- Status de quitação mensal (pago / pendente) com impacto direto na projeção de fluxo de caixa.

### 3.3. Registro e Categorização de Gastos Variáveis
- Registro de transações do cotidiano categorizadas (Alimentação, Lazer/Entretenimento, Transporte, Compras, Imprevistos, Outros).
- Cada registro conterá estritamente os atributos obrigatórios:
  - **Título**: Nome claro da despesa ou receita.
  - **Data**: Data do evento financeiro.
  - **Descrição**: Detalhamento opcional ou observação da compra.
  - **Valor**: Valor monetário numérico formatado na moeda ativa.
  - **Categoria**: Categoria correspondente pré-definida ou personalizada.

### 3.4. Entrada Multimodal: Chat Inteligente e Transcrição de Voz
- **Chat Conversacional**: Campo de mensagem rápida onde o usuário pode escrever livremente (ex.: *"Gastei 120 reais de gasolina no Posto Ipiranga hoje"*).
- **Gravação de Áudio / Voz**: Botão de microfone integrado para ditar as despesas.
- **Extração com IA (Gemini)**: Endpoint backend seguro que processa o texto ou transcrição de áudio e extrai com precisão um objeto estruturado JSON contendo `titulo`, `data`, `descricao`, `valor`, `categoria` e `tipo` (receita, fixo ou variavel), exibindo uma pré-visualização instantânea para confirmação ou salvamento automático com um clique.

### 3.5. Análise Detalhada dos Saldos Mensais com Gráficos Intuitivos
- **Gráfico de Evolução Temporal**: Linha/área de receitas versus despesas ao longo dos dias do mês.
- **Gráfico de Distribuição por Categoria**: Visualização em rosca/barra percentual das principais categorias de despesa.
- **Cartões de KPI Executivos**:
  - Saldo Líquido do Mês
  - Taxa de Poupança (% da receita não consumida)
  - Média de Gasto Diário
  - Projeção de Fechamento de Mês com base no ritmo atual (Burn Rate)

### 3.6. Alertas e Limites de Orçamento Definidos pelo Usuário
- Definição de tetos mensais por categoria (ex.: limite de R$ 800 em Lazer, R$ 1.500 em Alimentação) ou teto global de despesas.
- Indicador visual progressivo de consumo do orçamento (0% a 100%+).
- Notificações de alerta de acordo com faixas:
  - 🟢 Até 75%: Zona segura.
  - 🟡 75% a 99%: Alerta de atenção (orçamento próximo do limite).
  - 🔴 100% ou mais: Alerta de estouro com indicação do montante excedido.

### 3.7. Assistente de Insights de Economia Baseado em Hábitos
- Análise algorítmica e por IA dos padrões de gasto do usuário no período.
- Geração de recomendações concretas e acionáveis (ex.: identificar assinaturas recorrentes com baixo uso, despesas com alimentação fora de casa com impacto excessivo, e cálculo de quanto o usuário economizaria ajustando 10% de uma categoria variável específica).

### 3.8. Exportação de Relatórios Financeiros (PDF e CSV)
- **Exportação CSV**: Arquivo estruturado compatível com Excel, Google Planilhas e softwares de contabilidade, contendo todas as colunas padronizadas com separadores e codificação UTF-8.
- **Exportação PDF / Impressão Formatada**: Relatório executivo profissional com cabeçalho de período, sumário de saldos, detalhamento por categoria e extrato ordenado pronto para download ou impressão em modo escuro/claro.

### 3.9. Interface Dark Mode & Experiência de Usuário
- Paleta dark executive projetada para conforto visual e contraste WCAG AA.
- Alternância rápida para modo claro quando desejado.
- Numerais em fonte mono/tabular (`font-mono tabular-nums`) para leitura precisa de valores monetários.
- Arquitetura limpa sem "AI slop", sem badges de pílula estáticos, com divisão por espaçamento e divisores sutis de 1px.

---

## 4. Arquitetura do Sistema e Fluxo de Dados

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       INTERFACE DO USUÁRIO (React 19)                       │
│                                                                             │
│  ┌────────────────────────┬──────────────────────────────────────────────┐  │
│  │   Menu & Balanço       │  • Dashboard Executivo (KPIs + Gráficos)     │  │
│  │   • Saldo em Tempo Real│  • Gestão de Receitas & Gastos Fixos         │  │
│  │   • Limites / Alertas  │  • Extrato de Gastos Variáveis               │  │
│  │   • Configurações      │  • Assistente Chat & Entrada por Voz         │  │
│  │     (Moeda / Dark Mode)│  • Insights de Economia & Exportação         │  │
│  └────────────────────────┴──────────────────────────────────────────────┘  │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                         Chamadas API Locais / Estado
                                       │
┌──────────────────────────────────────▼──────────────────────────────────────┐
│                    API BACKEND & SERVIÇOS (Express / Node)                  │
│                                                                             │
│  ┌───────────────────────┐  ┌──────────────────────┐  ┌──────────────────┐  │
│  │ /api/ai/parse-expense │  │ /api/ai/insights     │  │ /api/ai/transcribe│  │
│  │ (Gemini 3.8 Flash     │  │ (Diagnóstico de      │  │ (Gemini Áudio /  │  │
│  │  extração de campos)  │  │  padrões de consumo) │  │  Web Speech API) │  │
│  └───────────────────────┘  └──────────────────────┘  └──────────────────┘  │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                      Persistência Segura (Local & Cloud)
                                       │
┌──────────────────────────────────────▼──────────────────────────────────────┐
│                    CAMADA DE ARMAZENAMENTO & EXPORTAÇÃO                     │
│  • LocalStorage reativo com sincronização de transações e configurações     │
│  • Gerador de relatórios CSV / PDF Client-side com formatação financeira    │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Critérios para Testar e Validar a Primeira Versão

Para assegurar que a versão 1.0 atenda a todos os padrões de qualidade e funcionalidade solicitados, os seguintes testes serão executados:

| Caso de Teste | Ação Executada | Resultado Esperado |
| :--- | :--- | :--- |
| **CT-01: Cadastro de Receita** | Informar receita mensal fixa (ex.: R$ 8.500,00) com data e título. | Saldo do mês atualiza instantaneamente para R$ 8.500,00 e reflete no gráfico e nos cartões de saldo. |
| **CT-02: Registro de Gasto Fixo** | Cadastrar gasto fixo (ex.: "Aluguel", R$ 2.500,00, Moradia). | Despesa é salva com os 5 campos (título, data, descrição, valor, categoria) e computada nas despesas fixas. |
| **CT-03: Registro de Gasto Variável** | Cadastrar compra avulsa (ex.: "Supermercado Semanal", R$ 420,50, Alimentação). | Despesa variável é registrada no extrato e deduzida do saldo livre restante do mês. |
| **CT-04: Entrada por Chat Inteligente** | Digitar no chat: *"Comprei remédio na farmácia por 78 reais ontem à noite"*. | O assistente extrai corretamente: Título ("Farmácia/Remédio"), Valor (78.00), Categoria ("Saúde"), Data (ontem) e Descrição. |
| **CT-05: Entrada por Voz** | Gravar áudio ou falar no microfone: *"Gastei 55 reais no Uber para o aeroporto"*. | A voz é transcrita e transformada na transação: Título ("Uber aeroporto"), Categoria ("Transporte"), Valor (55.00). |
| **CT-06: Alerta de Limite de Orçamento** | Definir teto de R$ 500 para "Lazer" e registrar despesas que totalizem R$ 550. | O sistema exibe badge de alerta sonoro/visual de limite ultrapassado (110%), indicando R$ 50 de excesso. |
| **CT-07: Gráficos de Saldo e Categoria** | Inserir múltiplos lançamentos em 3 categorias distintas. | O gráfico de rosca/distribuição exibe as proporções corretas e o gráfico de evolução plota a curva do saldo. |
| **CT-08: Geração de Insights de IA** | Solicitar diagnóstico financeiro na aba de Insights. | O sistema gera recomendações de economia realistas baseadas nos maiores centros de custo do usuário. |
| **CT-09: Exportação CSV e PDF** | Clicar em "Exportar CSV" e "Gerar Relatório PDF". | O arquivo CSV é baixado com as colunas corretas e acentuação UTF-8; o PDF abre pronto para impressão/salvamento. |
| **CT-10: Multi-Moeda & Dark Mode** | Alternar a moeda (BRL para USD ou EUR) e alternar tema Dark/Light. | Todos os valores têm seus símbolos e pontuações atualizados sem distorcer o valor numérico; o tema escuro reduz o cansaço visual com contraste aprovado. |
