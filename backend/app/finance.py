"""Regras de negócio financeiras (funções puras, sem acesso a banco)."""

from __future__ import annotations

from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Iterable, Mapping

from .categories import TOTAL_BUDGET_KEY
from .dates import days_in_month, elapsed_days, month_of

CENT = Decimal("0.01")
ZERO = Decimal("0")
WARNING_PCT = Decimal("75")
EXCEEDED_PCT = Decimal("100")


def money(value: Any) -> Decimal:
    """Converte qualquer valor numérico vindo do banco/JSON para Decimal com 2 casas."""
    if value is None:
        return ZERO
    return Decimal(str(value)).quantize(CENT, rounding=ROUND_HALF_UP)


def to_float(value: Decimal) -> float:
    return float(value.quantize(CENT, rounding=ROUND_HALF_UP))


def budget_status(spent: Decimal, limit: Decimal) -> tuple[str, Decimal]:
    """Faixa do orçamento: ok (<75%), warning (75%–99,99%), exceeded (>=100%)."""
    if limit <= 0:
        return "ok", ZERO
    pct = spent / limit * 100
    if pct >= EXCEEDED_PCT:
        return "exceeded", pct
    if pct >= WARNING_PCT:
        return "warning", pct
    return "ok", pct


def _alert(category: str, spent: Decimal, limit: Decimal) -> dict[str, Any]:
    status, pct = budget_status(spent, limit)
    return {
        "category": category,
        "spent": to_float(spent),
        "limit": to_float(limit),
        "percentage": float(pct.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)),
        "status": status,
        "remaining": to_float(max(ZERO, limit - spent)),
        "excess": to_float(max(ZERO, spent - limit)),
    }


def build_summary(
    transactions: Iterable[Mapping[str, Any]],
    budgets: Mapping[str, Any],
    month: str,
    today: date,
) -> dict[str, Any]:
    """Resumo do mês. `transactions` deve conter apenas lançamentos do mês informado."""
    txs = [t for t in transactions if str(t["date"]).startswith(month)]
    dim = days_in_month(month)

    income = fixed = variable = fixed_paid = ZERO
    breakdown: dict[str, Decimal] = {}
    daily_income = [ZERO] * dim
    daily_expense = [ZERO] * dim

    for t in txs:
        amount = money(t["amount"])
        day_idx = int(str(t["date"])[8:10]) - 1
        if t["type"] == "income":
            income += amount
            daily_income[day_idx] += amount
            continue
        if t["type"] == "fixed":
            fixed += amount
            if t.get("paid"):
                fixed_paid += amount
        else:
            variable += amount
        daily_expense[day_idx] += amount
        breakdown[t["category"]] = breakdown.get(t["category"], ZERO) + amount

    expenses = fixed + variable
    net = income - expenses
    free_cash = income - fixed

    elapsed = elapsed_days(month, today)
    daily_avg = (variable / elapsed) if elapsed else ZERO
    is_current = month == month_of(today)
    projected_variable = (daily_avg * dim) if is_current else variable
    projected_balance = income - fixed - projected_variable

    savings_rate = None
    if income > 0:
        savings_rate = float((net / income * 100).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))

    budget_map = {cat: money(v) for cat, v in budgets.items()}
    alerts = [
        _alert(cat, breakdown.get(cat, ZERO), limit)
        for cat, limit in sorted(budget_map.items())
        if cat != TOTAL_BUDGET_KEY
    ]
    alerts.sort(key=lambda a: -a["percentage"])
    total_alert = _alert(TOTAL_BUDGET_KEY, expenses, budget_map[TOTAL_BUDGET_KEY]) if TOTAL_BUDGET_KEY in budget_map else None

    cum_inc, cum_exp = ZERO, ZERO
    income_series, expense_series = [], []
    for i in range(dim):
        cum_inc += daily_income[i]
        cum_exp += daily_expense[i]
        income_series.append(to_float(cum_inc))
        expense_series.append(to_float(cum_exp))

    return {
        "month": month,
        "total_income": to_float(income),
        "total_fixed": to_float(fixed),
        "total_fixed_paid": to_float(fixed_paid),
        "total_fixed_pending": to_float(fixed - fixed_paid),
        "total_variable": to_float(variable),
        "total_expenses": to_float(expenses),
        "net_balance": to_float(net),
        "free_cash": to_float(free_cash),
        "savings_rate": savings_rate,
        "transaction_count": len(txs),
        "days_in_month": dim,
        "elapsed_days": elapsed,
        "daily_variable_average": to_float(daily_avg),
        "projected_variable": to_float(projected_variable),
        "projected_balance": to_float(projected_balance),
        "category_breakdown": {
            cat: to_float(val) for cat, val in sorted(breakdown.items(), key=lambda kv: -kv[1])
        },
        "budget_alerts": alerts,
        "total_budget": total_alert,
        "daily": {"income": income_series, "expense": expense_series},
    }


def crossed_threshold(before: Decimal, after: Decimal, limit: Decimal) -> str | None:
    """Faixa de alerta que passou a valer após um lançamento (None se não mudou para pior)."""
    rank = {"ok": 0, "warning": 1, "exceeded": 2}
    old, _ = budget_status(before, limit)
    new, _ = budget_status(after, limit)
    return new if rank[new] > rank[old] else None
