"""Consultas reutilizadas pelas rotas."""

from __future__ import annotations

from decimal import Decimal
from typing import Any, Optional

from .categories import TOTAL_BUDGET_KEY
from .dates import month_bounds
from .db import Database
from .finance import ZERO, crossed_threshold, money


async def month_transactions(db: Database, month: str) -> list[dict[str, Any]]:
    start, end = month_bounds(month)
    return await db.select(
        "transactions",
        [("date", f"gte.{start.isoformat()}"), ("date", f"lt.{end.isoformat()}"), ("order", "date.desc,created_at.desc")],
    )


async def budget_map(db: Database) -> dict[str, Any]:
    rows = await db.select("budgets", [("order", "category.asc")])
    return {r["category"]: money(r["limit_amount"]) for r in rows}


async def pending_recurring(db: Database, month: str) -> list[dict[str, Any]]:
    """Itens recorrentes ativos que ainda não foram lançados no mês."""
    items = await db.select("recurring_items", [("active", "eq.true"), ("order", "type.asc,day_of_month.asc")])
    if not items:
        return []
    txs = await month_transactions(db, month)
    done = {t.get("recurring_id") for t in txs if t.get("recurring_id")}
    return [i for i in items if i["id"] not in done]


async def budget_alert_for(db: Database, month: str, added: dict[str, Decimal]) -> Optional[dict]:
    """Alerta quando os valores recém-gravados (por categoria) fazem uma categoria
    ou o teto global cruzar 75% ou 100% do limite. Chamar DEPOIS de gravar."""
    budgets = await budget_map(db)
    if not budgets:
        return None
    expenses = [t for t in await month_transactions(db, month) if t["type"] != "income"]
    checks = [(category, delta, [t for t in expenses if t["category"] == category]) for category, delta in added.items()]
    checks.append((TOTAL_BUDGET_KEY, sum(added.values(), ZERO), expenses))

    for key, delta, rows in checks:
        limit = budgets.get(key)
        if not limit:
            continue
        spent_after = sum((money(t["amount"]) for t in rows), ZERO)
        level = crossed_threshold(spent_after - delta, spent_after, limit)
        if level:
            return {
                "category": key,
                "status": level,
                "spent": float(spent_after),
                "limit": float(limit),
                "percentage": round(float(spent_after / limit * 100), 1),
                "excess": float(max(ZERO, spent_after - limit)),
            }
    return None
