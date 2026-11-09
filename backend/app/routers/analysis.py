"""Resumo do mês, insights de economia e exportação (CSV/PDF)."""

from __future__ import annotations

from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import Response

from ..ai import GeminiClient
from ..dates import previous_month
from ..db import Database
from ..deps import CurrentUser, get_db, rate_limit
from ..exporting import to_csv, to_pdf
from ..finance import build_summary, money, to_float
from ..insights import rule_insights, total_potential
from ..repository import budget_map, month_transactions
from ..schemas import Month

router = APIRouter(prefix="/api", tags=["analysis"])

Lang = Literal["pt", "en"]
Currency = Literal["BRL", "USD", "EUR", "GBP"]
VALID_INSIGHT_TYPES = {"warning", "opportunity", "tip", "achievement"}


async def _summary(db: Database, month: str, today: date) -> tuple[dict, list[dict]]:
    txs = await month_transactions(db, month)
    return build_summary(txs, await budget_map(db), month, today), txs


@router.get("/summary")
async def get_summary(
    month: Month = Query(...),
    today: Optional[date] = Query(None, description="Data local do usuário (AAAA-MM-DD)"),
    db: Database = Depends(get_db),
) -> dict:
    summary, _ = await _summary(db, month, today or date.today())
    return summary


def _validate_ai_insights(items: list[dict], max_savings: float) -> list[dict]:
    valid = []
    for idx, item in enumerate(items or []):
        if not isinstance(item, dict):
            continue
        type_ = str(item.get("type", "")).strip()
        title = str(item.get("title", "")).strip()
        description = str(item.get("description", "")).strip()
        action = str(item.get("action", "")).strip()
        if type_ not in VALID_INSIGHT_TYPES or not title or not description or not action:
            continue
        try:
            savings = max(0.0, min(float(item.get("potential_savings") or 0), max_savings))
        except (TypeError, ValueError):
            savings = 0.0
        valid.append(
            {
                "id": f"ia_{idx}",
                "type": type_,
                "title": title[:80],
                "description": description[:400],
                "action": action[:200],
                "potential_savings": to_float(money(savings)),
                "source": "ia",
            }
        )
    return valid


@router.get("/insights")
async def get_insights(
    request: Request,
    month: Month = Query(...),
    today: Optional[date] = Query(None),
    lang: Lang = Query("pt"),
    currency: Currency = Query("BRL"),
    db: Database = Depends(get_db),
    _limit: CurrentUser = Depends(rate_limit("insights", limit=10)),
) -> dict:
    today = today or date.today()
    summary, txs = await _summary(db, month, today)
    previous, _ = await _summary(db, previous_month(month), today)
    rules = rule_insights(summary, txs, previous if previous["transaction_count"] else None, currency, lang)

    insights, source = rules, "regras"
    ai: GeminiClient = request.app.state.ai
    if ai.enabled and summary["transaction_count"] > 0:
        context = {
            "moeda": currency,
            "receitas": summary["total_income"],
            "gastos_fixos": summary["total_fixed"],
            "gastos_variaveis": summary["total_variable"],
            "saldo": summary["net_balance"],
            "taxa_poupanca_pct": summary["savings_rate"],
            "despesas_por_categoria": summary["category_breakdown"],
            "despesas_por_categoria_mes_anterior": previous["category_breakdown"],
            "limites": summary["budget_alerts"],
            "media_diaria_variavel": summary["daily_variable_average"],
        }
        ai_items = await ai.insights(context, [{k: i[k] for k in ("type", "title", "description", "potential_savings")} for i in rules], lang)
        validated = _validate_ai_insights(ai_items or [], summary["total_expenses"])
        if len(validated) >= 2:
            insights, source = validated, "ia"

    return {
        "insights": insights,
        "total_potential_savings": total_potential(insights, summary["total_expenses"]),
        "source": source,
    }


@router.get("/export/csv")
async def export_csv(month: Month = Query(...), lang: Lang = Query("pt"), db: Database = Depends(get_db)) -> Response:
    txs = await month_transactions(db, month)
    return Response(
        content=to_csv(txs, lang).encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="mozicash_{month}.csv"'},
    )


@router.get("/export/pdf")
async def export_pdf(
    month: Month = Query(...),
    lang: Lang = Query("pt"),
    currency: Currency = Query("BRL"),
    today: Optional[date] = Query(None),
    db: Database = Depends(get_db),
    _limit: CurrentUser = Depends(rate_limit("pdf", limit=10)),
) -> Response:
    summary, txs = await _summary(db, month, today or date.today())
    return Response(
        content=to_pdf(summary, txs, month, currency, lang),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="mozicash_{month}.pdf"'},
    )
