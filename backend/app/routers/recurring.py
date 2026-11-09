"""Itens recorrentes: receitas e gastos fixos que se repetem todo mês.

O usuário cadastra uma vez; a cada mês o app SUGERE os lançamentos e o
usuário confirma (podendo ajustar o valor). Nada é lançado sozinho.
"""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query

from ..dates import date_in_month
from ..db import Database, DatabaseError
from ..deps import CurrentUser, get_current_user, get_db
from ..repository import pending_recurring
from ..schemas import ConfirmRecurringIn, Month, RecurringIn

router = APIRouter(prefix="/api/recurring", tags=["recurring"])


@router.get("")
async def list_recurring(db: Database = Depends(get_db)) -> list[dict]:
    return await db.select("recurring_items", [("order", "type.asc,day_of_month.asc,title.asc")])


@router.post("", status_code=201)
async def create_recurring(
    payload: RecurringIn,
    db: Database = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    return (await db.insert("recurring_items", {**payload.model_dump(), "user_id": user.id}))[0]


@router.put("/{item_id}")
async def update_recurring(item_id: UUID, payload: RecurringIn, db: Database = Depends(get_db)) -> dict:
    updated = await db.update("recurring_items", [("id", f"eq.{item_id}")], payload.model_dump())
    if not updated:
        raise HTTPException(status_code=404, detail="Item recorrente não encontrado.")
    return updated[0]


@router.delete("/{item_id}", status_code=204)
async def delete_recurring(item_id: UUID, db: Database = Depends(get_db)) -> None:
    # Lançamentos já feitos continuam existindo (recurring_id vira NULL).
    deleted = await db.delete("recurring_items", [("id", f"eq.{item_id}")])
    if not deleted:
        raise HTTPException(status_code=404, detail="Item recorrente não encontrado.")


@router.get("/pending")
async def list_pending(month: Month = Query(...), db: Database = Depends(get_db)) -> list[dict]:
    return await pending_recurring(db, month)


@router.post("/confirm", status_code=201)
async def confirm_pending(
    payload: ConfirmRecurringIn,
    db: Database = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    pending = {item["id"]: item for item in await pending_recurring(db, payload.month)}
    requested = [(str(i.id), i.amount) for i in payload.items] or [(item_id, None) for item_id in pending]

    created, skipped = [], []
    for req_id, req_amount in requested:
        item = pending.get(req_id)
        if not item:
            skipped.append(req_id)  # já lançado no mês, inativo ou inexistente
            continue
        row = {
            "user_id": user.id,
            "type": item["type"],
            "title": item["title"],
            "description": item["description"],
            "amount": req_amount if req_amount is not None else item["amount"],
            "category": item["category"],
            "date": date_in_month(payload.month, int(item["day_of_month"])),
            "paid": False,
            "recurring_id": item["id"],
        }
        try:
            created.extend(await db.insert("transactions", row))
        except DatabaseError as exc:
            if exc.status_code == 409:  # confirmado em paralelo (índice único recurring_id + mês)
                skipped.append(req_id)
                continue
            raise
    return {"created": created, "skipped": skipped}
