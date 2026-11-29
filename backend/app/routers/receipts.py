"""Nota fiscal por foto: leitura (IA) → revisão pelo usuário → gravação."""

from __future__ import annotations

import base64
import binascii
from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request

from ..ai import GeminiClient
from ..db import Database, DatabaseError
from ..deps import CurrentUser, get_current_user, get_db, rate_limit
from ..finance import ZERO
from ..receipts import normalize_scan, transaction_rows
from ..repository import budget_alert_for
from ..schemas import ReceiptIn, ReceiptScanIn

router = APIRouter(prefix="/api/receipts", tags=["receipts"])

MAX_IMAGE_BYTES = 5 * 1024 * 1024


def _decode_image(payload: ReceiptScanIn) -> bytes:
    """Decodifica o base64 e confere se o conteúdo é mesmo uma imagem do tipo declarado."""
    raw = payload.image.split(",", 1)[1] if payload.image.startswith("data:") else payload.image
    try:
        data = base64.b64decode(raw, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=422, detail="Imagem inválida. Tire a foto de novo.") from None
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Foto grande demais (máx. 5 MB).")

    signatures = {
        "image/jpeg": data[:3] == b"\xff\xd8\xff",
        "image/png": data[:8] == b"\x89PNG\r\n\x1a\n",
        "image/webp": data[:4] == b"RIFF" and data[8:12] == b"WEBP",
        "image/heic": data[4:8] == b"ftyp",
        "image/heif": data[4:8] == b"ftyp",
    }
    if not signatures[payload.mime_type]:
        raise HTTPException(status_code=422, detail="O arquivo enviado não é uma imagem válida.")
    return data


@router.post("/scan")
async def scan_receipt(
    payload: ReceiptScanIn,
    request: Request,
    _user: CurrentUser = Depends(rate_limit("receipt", limit=10)),
) -> dict:
    image = _decode_image(payload)
    ai: GeminiClient = request.app.state.ai
    if not ai.enabled:
        raise HTTPException(
            status_code=503,
            detail="A leitura de nota fiscal usa IA, que não está configurada neste servidor (GEMINI_API_KEY).",
        )

    today = payload.today or date.today()
    if abs((today - date.today()).days) > 1:
        today = date.today()

    result = await ai.read_receipt(image, payload.mime_type, today, payload.lang)
    if result is None:
        raise HTTPException(status_code=502, detail="Não consegui ler a nota agora. Tente de novo em instantes.")
    draft = normalize_scan(result, today)
    if result.get("is_receipt") is not True or not draft["items"]:
        raise HTTPException(
            status_code=422,
            detail="Não encontrei itens de nota fiscal nesta foto. Fotografe a nota inteira, reta e com boa luz.",
        )
    return {"data": draft, "source": "ia"}


@router.post("", status_code=201)
async def save_receipt(
    payload: ReceiptIn,
    db: Database = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    items = [i.model_dump() for i in payload.items]
    rows = transaction_rows(payload.store_name, payload.date, items, payload.discount)
    total = sum((r["amount"] for r in rows), ZERO)

    receipt = (
        await db.insert(
            "receipts",
            {
                "user_id": user.id,
                "store_name": payload.store_name,
                "purchase_date": payload.date,
                "total_amount": total,
                "discount": payload.discount,
                "printed_total": payload.printed_total,
                "item_count": len(items),
            },
        )
    )[0]
    try:
        await db.insert(
            "receipt_items",
            [{**item, "user_id": user.id, "receipt_id": receipt["id"], "position": n} for n, item in enumerate(items)],
        )
        saved = await db.insert("transactions", [{**row, "user_id": user.id, "receipt_id": receipt["id"]} for row in rows])
    except DatabaseError:
        # Desfaz a nota: a exclusão em cascata leva junto o que já tiver sido gravado.
        await db.delete("receipts", [("id", f"eq.{receipt['id']}")])
        raise

    alert = await budget_alert_for(db, payload.date.isoformat()[:7], {r["category"]: r["amount"] for r in rows})
    return {"receipt": receipt, "transactions": saved, "budget_alert": alert}


@router.get("/{receipt_id}")
async def get_receipt(receipt_id: UUID, db: Database = Depends(get_db)) -> dict:
    found = await db.select("receipts", [("id", f"eq.{receipt_id}")])
    if not found:
        raise HTTPException(status_code=404, detail="Nota fiscal não encontrada.")
    items = await db.select("receipt_items", [("receipt_id", f"eq.{receipt_id}"), ("order", "position.asc")])
    return {**found[0], "items": items}


@router.delete("/{receipt_id}", status_code=204)
async def delete_receipt(receipt_id: UUID, db: Database = Depends(get_db)) -> None:
    deleted = await db.delete("receipts", [("id", f"eq.{receipt_id}")])
    if not deleted:
        raise HTTPException(status_code=404, detail="Nota fiscal não encontrada.")
