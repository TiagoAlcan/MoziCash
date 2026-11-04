"""Metadados (categorias), preferências do usuário e status do servidor."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from ..categories import CATEGORIES, TOTAL_BUDGET_KEY
from ..config import Settings, get_settings
from ..db import Database
from ..deps import CurrentUser, get_current_user, get_db
from ..schemas import SettingsIn

router = APIRouter(prefix="/api", tags=["meta"])


@router.get("/health")
async def health(request: Request, settings: Settings = Depends(get_settings)) -> dict:
    return {
        "status": "ok",
        "supabase_configured": settings.supabase_configured,
        "ai_enabled": request.app.state.ai.enabled,
    }


@router.get("/meta")
async def meta(request: Request) -> dict:
    return {
        "categories": CATEGORIES,
        "total_budget_key": TOTAL_BUDGET_KEY,
        "ai_enabled": request.app.state.ai.enabled,
    }


@router.get("/settings")
async def get_user_settings(db: Database = Depends(get_db)) -> dict:
    rows = await db.select("user_settings")
    return rows[0] if rows else SettingsIn().model_dump()


@router.put("/settings")
async def save_user_settings(
    payload: SettingsIn,
    db: Database = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    saved = await db.upsert("user_settings", {**payload.model_dump(), "user_id": user.id}, on_conflict="user_id")
    return saved[0]
