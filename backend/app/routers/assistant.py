"""Assistente de entrada por chat/voz: transforma uma frase em lançamento para revisão."""

from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, Request

from ..ai import GeminiClient
from ..categories import match_category, normalize_category
from ..deps import CurrentUser, rate_limit
from ..parser import parse_text, to_decimal
from ..schemas import ParseIn

router = APIRouter(prefix="/api/assistant", tags=["assistant"])

VALID_TYPES = {"income", "fixed", "variable"}


def merge_ai_result(base: dict[str, Any], ai: dict[str, Any] | None, today: date) -> tuple[dict[str, Any], str]:
    """Usa o que a IA trouxe de válido e mantém o resultado das regras para o resto."""
    if not ai:
        return base, "regras"
    result = dict(base)

    tx_type = str(ai.get("type", "")).strip()
    if tx_type in VALID_TYPES:
        result["type"] = tx_type

    # Categoria: a da IA se for válida para o tipo; senão a das regras; senão "Outros" do tipo.
    base_category = None if "category" in base["missing"] else match_category(result["type"], base["category"])
    category = match_category(result["type"], str(ai.get("category", ""))) or base_category
    result["category"] = category or normalize_category(result["type"], None)

    title = str(ai.get("title", "")).strip()
    if title:
        result["title"] = title[:80]

    try:
        when = date.fromisoformat(str(ai.get("date", ""))[:10])
        if abs((when - today).days) <= 400:
            result["date"] = when.isoformat()
    except ValueError:
        pass

    amount = ai.get("amount")
    if amount is not None:
        parsed = to_decimal(str(amount).replace(",", "."))
        if parsed is not None and parsed < 10_000_000_000:
            result["amount"] = float(parsed)

    result["missing"] = [
        name
        for name, absent in (("amount", result.get("amount") is None), ("title", not result.get("title")), ("category", category is None))
        if absent
    ]
    return result, "ia"


@router.post("/parse")
async def parse_entry(
    payload: ParseIn,
    request: Request,
    _user: CurrentUser = Depends(rate_limit("assistant", limit=20)),
) -> dict:
    today = payload.today or date.today()
    # Aceita a data enviada pelo navegador (fuso local do usuário), com tolerância de 1 dia.
    if abs((today - date.today()).days) > 1:
        today = date.today()

    base = parse_text(payload.text, today).to_dict()
    ai: GeminiClient = request.app.state.ai
    ai_result = await ai.parse_transaction(payload.text, today, payload.lang) if ai.enabled else None
    result, source = merge_ai_result(base, ai_result, today)
    result["description"] = payload.text  # descrição é obrigatória: guarda a frase original
    return {"data": result, "source": source}

