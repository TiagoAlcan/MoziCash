"""Consultas reutilizadas pelas rotas."""

from __future__ import annotations

from typing import Any

from .dates import month_bounds
from .db import Database
from .finance import money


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
