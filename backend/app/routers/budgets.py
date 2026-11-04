"""Limites de orçamento por categoria e teto global."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..db import Database
from ..deps import CurrentUser, get_current_user, get_db
from ..finance import to_float
from ..repository import budget_map
from ..schemas import BudgetIn

router = APIRouter(prefix="/api/budgets", tags=["budgets"])


@router.get("")
async def list_budgets(db: Database = Depends(get_db)) -> dict[str, float]:
    return {cat: to_float(val) for cat, val in (await budget_map(db)).items()}


@router.put("")
async def set_budget(
    payload: BudgetIn,
    db: Database = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    saved = await db.upsert(
        "budgets",
        {"user_id": user.id, "category": payload.category, "limit_amount": payload.limit_amount},
        on_conflict="user_id,category",
    )
    return saved[0]


@router.delete("/{category}", status_code=204)
async def delete_budget(category: str, db: Database = Depends(get_db)) -> None:
    # No filtro "eq." do PostgREST o valor é literal (o httpx codifica espaço, "&" etc. na URL).
    deleted = await db.delete("budgets", [("category", f"eq.{category}")])
    if not deleted:
        raise HTTPException(status_code=404, detail="Limite não encontrado.")

