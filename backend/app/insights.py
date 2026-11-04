"""Motor de insights de economia por regras (funciona sem IA)."""

from __future__ import annotations

from decimal import Decimal
from typing import Any, Mapping, Optional, Sequence

from .categories import TOTAL_BUDGET_KEY
from .finance import money, to_float
from .formatting import format_money

SMALL_PURCHASE_LIMIT = Decimal("30")
SMALL_PURCHASE_MIN_COUNT = 6
GROWTH_MIN_PCT = Decimal("25")
GROWTH_MIN_ABS = Decimal("50")

_PRIORITY = {"warning": 0, "opportunity": 1, "tip": 2, "achievement": 3}


def _insight(id_: str, type_: str, title: str, description: str, action: str, savings: Decimal | float = 0) -> dict:
    return {
        "id": id_,
        "type": type_,
        "title": title,
        "description": description,
        "action": action,
        "potential_savings": to_float(money(savings)),
        "source": "regras",
    }


def rule_insights(
    summary: Mapping[str, Any],
    transactions: Sequence[Mapping[str, Any]],
    previous: Optional[Mapping[str, Any]] = None,
    currency: str = "BRL",
    lang: str = "pt",
) -> list[dict]:
    pt = lang != "en"

    def L(pt_text: str, en_text: str) -> str:
        return pt_text if pt else en_text

    def M(value: Any) -> str:
        return format_money(value, currency, lang)

    income = money(summary["total_income"])
    fixed = money(summary["total_fixed"])
    variable = money(summary["total_variable"])
    expenses = money(summary["total_expenses"])
    net = money(summary["net_balance"])
    breakdown = {k: money(v) for k, v in summary["category_breakdown"].items()}
    out: list[dict] = []

    if expenses == 0 and income == 0:
        return [
            _insight(
                "empty",
                "tip",
                L("Comece registrando o mês", "Start logging this month"),
                L("Ainda não há lançamentos neste mês para analisar.", "There are no entries this month yet."),
                L("Cadastre sua receita e seus gastos recorrentes.", "Add your income and recurring expenses."),
            )
        ]

    if income == 0:
        out.append(
            _insight(
                "no_income",
                "warning",
                L("Receita do mês não cadastrada", "No income recorded"),
                L(
                    f"Há {M(expenses)} em despesas, mas nenhuma receita no mês — sem ela não é possível medir saldo nem poupança.",
                    f"There are {M(expenses)} in expenses but no income this month, so balance and savings can't be measured.",
                ),
                L("Cadastre sua receita mensal (de preferência como recorrente).", "Add your monthly income (ideally as recurring)."),
            )
        )
    else:
        # Saldo negativo
        if net < 0:
            out.append(
                _insight(
                    "negative",
                    "warning",
                    L("Mês fechando no vermelho", "Month in the red"),
                    L(
                        f"As despesas ({M(expenses)}) superam a receita ({M(income)}) em {M(-net)}.",
                        f"Expenses ({M(expenses)}) exceed income ({M(income)}) by {M(-net)}.",
                    ),
                    L("Corte gastos variáveis não essenciais até zerar o déficit.", "Cut non-essential variable spending until the gap closes."),
                    min(-net, variable),
                )
            )

        # Regra 50/30/20 — fixos
        fixed_pct = fixed / income * 100
        if fixed_pct > 50:
            renegotiable = sum(
                (v for k, v in breakdown.items() if k in {"Assinaturas", "Internet & telefonia", "Contas de consumo", "Outros fixos"}),
                Decimal(0),
            )
            out.append(
                _insight(
                    "fixed_high",
                    "warning",
                    L("Gastos fixos acima de 50%", "Fixed costs above 50%"),
                    L(
                        f"Seus gastos fixos ({M(fixed)}) consomem {fixed_pct:.0f}% da receita; o recomendado é até 50%.",
                        f"Your fixed costs ({M(fixed)}) take {fixed_pct:.0f}% of income; the guideline is up to 50%.",
                    ),
                    L("Renegocie internet, telefone, contas e assinaturas.", "Renegotiate internet, phone, utilities and subscriptions."),
                    renegotiable * Decimal("0.10"),
                )
            )
        elif fixed > 0:
            out.append(
                _insight(
                    "fixed_ok",
                    "achievement",
                    L("Gastos fixos sob controle", "Fixed costs under control"),
                    L(
                        f"Seus gastos fixos representam {fixed_pct:.0f}% da receita, dentro do limite de 50%.",
                        f"Fixed costs are {fixed_pct:.0f}% of income, within the 50% guideline.",
                    ),
                    L("Mantenha essa margem e direcione a sobra para a reserva.", "Keep this margin and route the surplus to savings."),
                )
            )

        # Regra 50/30/20 — variáveis
        variable_pct = variable / income * 100
        if variable_pct > 30:
            gap = variable - income * Decimal("0.30")
            out.append(
                _insight(
                    "variable_high",
                    "warning",
                    L("Gastos variáveis acima de 30%", "Variable spending above 30%"),
                    L(
                        f"Os gastos do dia a dia somam {M(variable)} ({variable_pct:.0f}% da receita). Para ficar em 30%, o teto seria {M(income * Decimal('0.30'))}.",
                        f"Day-to-day spending is {M(variable)} ({variable_pct:.0f}% of income). To stay at 30% the cap would be {M(income * Decimal('0.30'))}.",
                    ),
                    L("Defina limites para as categorias variáveis maiores.", "Set limits for your largest variable categories."),
                    min(gap, variable * Decimal("0.20")),
                )
            )

        # Taxa de poupança
        rate = summary.get("savings_rate")
        if rate is not None and rate >= 20:
            out.append(
                _insight(
                    "savings_ok",
                    "achievement",
                    L("Meta de 20% de poupança atingida", "20% savings goal reached"),
                    L(f"Você está guardando {rate:.1f}% da receita ({M(net)}).", f"You're saving {rate:.1f}% of income ({M(net)})."),
                    L("Automatize a transferência para investimentos no dia do salário.", "Automate a transfer to investments on payday."),
                )
            )
        elif rate is not None and rate >= 0:
            target = income * Decimal("0.20")
            out.append(
                _insight(
                    "savings_low",
                    "tip",
                    L("Pague-se primeiro", "Pay yourself first"),
                    L(
                        f"Sua taxa de poupança está em {rate:.1f}%. A meta de 20% significa guardar {M(target)} por mês.",
                        f"Your savings rate is {rate:.1f}%. A 20% goal means saving {M(target)} a month.",
                    ),
                    L("Programe uma transferência automática logo após receber.", "Schedule an automatic transfer right after payday."),
                )
            )

    # Maior categoria variável
    variable_breakdown: dict[str, Decimal] = {}
    for t in transactions:
        if t["type"] == "variable":
            variable_breakdown[t["category"]] = variable_breakdown.get(t["category"], Decimal(0)) + money(t["amount"])
    if variable > 0 and variable_breakdown:
        top_cat, top_val = max(variable_breakdown.items(), key=lambda kv: kv[1])
        share = top_val / variable * 100
        if share >= 30 and top_val >= 100:
            out.append(
                _insight(
                    "top_category",
                    "opportunity",
                    L(f"Foco em {top_cat}", f"Focus on {top_cat}"),
                    L(
                        f"{top_cat} concentra {share:.0f}% dos gastos variáveis ({M(top_val)}). Reduzir 15% economiza {M(top_val * Decimal('0.15'))} por mês.",
                        f"{top_cat} accounts for {share:.0f}% of variable spending ({M(top_val)}). Cutting 15% saves {M(top_val * Decimal('0.15'))} a month.",
                    ),
                    L(f"Defina um limite mensal para {top_cat}.", f"Set a monthly limit for {top_cat}."),
                    top_val * Decimal("0.15"),
                )
            )

    # Pequenas compras frequentes ("gastos fantasmas")
    small = [money(t["amount"]) for t in transactions if t["type"] == "variable" and money(t["amount"]) < SMALL_PURCHASE_LIMIT]
    if len(small) >= SMALL_PURCHASE_MIN_COUNT:
        total_small = sum(small, Decimal(0))
        out.append(
            _insight(
                "small_purchases",
                "opportunity",
                L("Pequenos gastos somam muito", "Small purchases add up"),
                L(
                    f"Foram {len(small)} compras abaixo de {M(SMALL_PURCHASE_LIMIT)}, somando {M(total_small)} no mês.",
                    f"You made {len(small)} purchases under {M(SMALL_PURCHASE_LIMIT)}, totaling {M(total_small)} this month.",
                ),
                L("Estabeleça uma verba semanal para cafés, lanches e apps.", "Set a weekly allowance for coffee, snacks and apps."),
                total_small * Decimal("0.30"),
            )
        )

    # Assinaturas
    subs = sorted(money(t["amount"]) for t in transactions if t["category"] == "Assinaturas")
    if len(subs) >= 2:
        out.append(
            _insight(
                "subscriptions",
                "tip",
                L("Revise suas assinaturas", "Review your subscriptions"),
                L(
                    f"Você tem {len(subs)} assinaturas somando {M(sum(subs, Decimal(0)))} por mês.",
                    f"You have {len(subs)} subscriptions totaling {M(sum(subs, Decimal(0)))} a month.",
                ),
                L("Cancele a que você menos usou nos últimos 30 dias.", "Cancel the one you used least in the last 30 days."),
                subs[0],
            )
        )

    # Crescimento em relação ao mês anterior
    if previous:
        prev_breakdown = {k: money(v) for k, v in previous.get("category_breakdown", {}).items()}
        growths = []
        for cat, val in breakdown.items():
            before = prev_breakdown.get(cat, Decimal(0))
            if before > 0 and val - before >= GROWTH_MIN_ABS and (val - before) / before * 100 >= GROWTH_MIN_PCT:
                growths.append((val - before, cat, before, val))
        if growths:
            diff, cat, before, val = max(growths)
            out.append(
                _insight(
                    f"growth_{cat}",
                    "warning",
                    L(f"{cat} subiu em relação ao mês passado", f"{cat} grew vs last month"),
                    L(
                        f"{cat} passou de {M(before)} para {M(val)} (+{M(diff)}).",
                        f"{cat} went from {M(before)} to {M(val)} (+{M(diff)}).",
                    ),
                    L(f"Volte ao patamar do mês anterior em {cat}.", f"Return to last month's level in {cat}."),
                    diff,
                )
            )

    # Limites de orçamento
    alerts = list(summary.get("budget_alerts", []))
    if summary.get("total_budget"):
        alerts.append(summary["total_budget"])
    for alert in alerts:
        name = L("Teto global", "Global cap") if alert["category"] == TOTAL_BUDGET_KEY else alert["category"]
        if alert["status"] == "exceeded":
            out.append(
                _insight(
                    f"budget_{alert['category']}",
                    "warning",
                    L(f"Limite estourado: {name}", f"Limit exceeded: {name}"),
                    L(
                        f"Gasto de {M(alert['spent'])} para um limite de {M(alert['limit'])} ({alert['percentage']:.0f}%).",
                        f"Spent {M(alert['spent'])} against a {M(alert['limit'])} limit ({alert['percentage']:.0f}%).",
                    ),
                    L("Suspenda gastos não essenciais até o fim do mês." if alert["category"] == TOTAL_BUDGET_KEY else "Suspenda novos gastos nessa categoria até o fim do mês.",
                      "Pause non-essential spending until month end." if alert["category"] == TOTAL_BUDGET_KEY else "Pause new spending in this category until month end."),
                    alert["excess"],
                )
            )
        elif alert["status"] == "warning":
            out.append(
                _insight(
                    f"budget_{alert['category']}",
                    "warning",
                    L(f"Atenção ao limite: {name}", f"Approaching limit: {name}"),
                    L(
                        f"Já foram usados {alert['percentage']:.0f}% do limite ({M(alert['remaining'])} restantes).",
                        f"{alert['percentage']:.0f}% of the limit is used ({M(alert['remaining'])} left).",
                    ),
                    L("Planeje os próximos gastos do mês." if alert["category"] == TOTAL_BUDGET_KEY else "Planeje os próximos gastos dessa categoria.",
                      "Plan the rest of this month's spending." if alert["category"] == TOTAL_BUDGET_KEY else "Plan the next purchases in this category."),
                )
            )

    out.sort(key=lambda i: (_PRIORITY.get(i["type"], 9), -i["potential_savings"]))
    return out


def total_potential(insights: Sequence[Mapping[str, Any]], total_expenses: Any) -> float:
    """Soma das economias estimadas, limitada ao total de despesas do mês (evita números irreais)."""
    total = sum((money(i.get("potential_savings", 0)) for i in insights), Decimal(0))
    return to_float(min(total, money(total_expenses)))
