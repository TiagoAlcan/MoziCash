"""Lançamentos: receitas, gastos fixos e gastos variáveis."""

from __future__ import annotations

from uuid import UUID

from decimal import Decimal
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from ..categories import TOTAL_BUDGET_KEY
from ..db import Database, DatabaseError
from ..deps import CurrentUser, get_current_user, get_db
from ..finance import ZERO, crossed_threshold, money
from ..repository import budget_map, month_transactions
from ..schemas import Month, PaidIn, TransactionIn

router = APIRouter(prefix="/api/transactions", tags=["transactions"])


def _row(payload: TransactionIn) -> dict[str, Any]:
    return {
        "type": payload.type,
        "title": payload.title,
        "date": payload.date,
        "description": payload.description,
        "amount": payload.amount,
        "category": payload.category,
        "paid": payload.paid,
    }


async def _budget_alert(db: Database, tx: dict[str, Any], previous_amount: Decimal = ZERO) -> Optional[dict]:
    """Alerta quando um lançamento faz a categoria (ou o teto global) cruzar 75% ou 100% do limite."""
    if tx["type"] == "income":
        return None
    budgets = await budget_map(db)
    if not budgets:
        return None
    txs = await month_transactions(db, month_of_tx(tx))
    expenses = [t for t in txs if t["type"] != "income"]
    amount = money(tx["amount"])

    for key, spent_after in (
        (tx["category"], sum((money(t["amount"]) for t in expenses if t["category"] == tx["category"]), ZERO)),
        (TOTAL_BUDGET_KEY, sum((money(t["amount"]) for t in expenses), ZERO)),
    ):
        limit = budgets.get(key)
        if not limit:
            continue
        spent_before = spent_after - amount + previous_amount
        level = crossed_threshold(spent_before, spent_after, limit)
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


def month_of_tx(tx: dict[str, Any]) -> str:
    return str(tx["date"])[:7]


@router.get("")
async def list_transactions(month: Month = Query(...), db: Database = Depends(get_db)) -> list[dict]:
    return await month_transactions(db, month)


@router.post("", status_code=201)
async def create_transaction(
    payload: TransactionIn,
    db: Database = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    recurring = None
    row = {**_row(payload), "user_id": user.id}
    if payload.make_recurring:
        created = await db.insert(
            "recurring_items",
            {
                "user_id": user.id,
                "type": payload.type,
                "title": payload.title,
                "description": payload.description,
                "amount": payload.amount,
                "category": payload.category,
                "day_of_month": payload.date.day,
                "active": True,
            },
        )
        recurring = created[0]
        row["recurring_id"] = recurring["id"]

    try:
        saved = (await db.insert("transactions", row))[0]
    except DatabaseError:
        if recurring:  # não deixa um item recorrente órfão
            await db.delete("recurring_items", [("id", f"eq.{recurring['id']}")])
        raise
    return {"transaction": saved, "recurring": recurring, "budget_alert": await _budget_alert(db, saved)}


@router.put("/{tx_id}")
async def update_transaction(tx_id: UUID, payload: TransactionIn, db: Database = Depends(get_db)) -> dict:
    existing = await db.select("transactions", [("id", f"eq.{tx_id}")])
    if not existing:
        raise HTTPException(status_code=404, detail="Lançamento não encontrado.")
    previous = existing[0]
    updated = await db.update("transactions", [("id", f"eq.{tx_id}")], _row(payload))
    if not updated:
        raise HTTPException(status_code=404, detail="Lançamento não encontrado.")
    saved = updated[0]
    same_bucket = previous["category"] == saved["category"] and month_of_tx(previous) == month_of_tx(saved)
    alert = await _budget_alert(db, saved, money(previous["amount"]) if same_bucket and previous["type"] != "income" else ZERO)
    return {"transaction": saved, "recurring": None, "budget_alert": alert}


@router.patch("/{tx_id}/paid")
async def set_paid(tx_id: UUID, payload: PaidIn, db: Database = Depends(get_db)) -> dict:
    updated = await db.update("transactions", [("id", f"eq.{tx_id}"), ("type", "eq.fixed")], {"paid": payload.paid})
    if not updated:
        raise HTTPException(status_code=404, detail="Gasto fixo não encontrado.")
    return updated[0]


@router.delete("/{tx_id}", status_code=204)
async def delete_transaction(tx_id: UUID, db: Database = Depends(get_db)) -> None:
    deleted = await db.delete("transactions", [("id", f"eq.{tx_id}")])
    if not deleted:
        raise HTTPException(status_code=404, detail="Lançamento não encontrado.")
