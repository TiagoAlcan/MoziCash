"""Assistente de entrada por chat/voz: transforma uma frase (ou um áudio) em lançamento para revisão.

Fluxo de NLP:
1. Regras locais (parser) extraem uma base, que funciona mesmo sem IA.
2. A IA (Gemini) interpreta a frase/áudio; o que ela trouxer de válido substitui a base.
3. Uma conferência cruzada compara as duas leituras com a frase original e devolve
   ``checks``: pontos que o usuário deve confirmar antes de salvar.
"""

from __future__ import annotations

import base64
import binascii
import re
from datetime import date
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Request

from ..ai import GeminiClient
from ..categories import FALLBACK_CATEGORY, match_category, normalize_category
from ..deps import CurrentUser, rate_limit
from ..parser import extract_amount, fold, parse_text, to_decimal
from ..schemas import DraftIn, ParseIn, VoiceIn

router = APIRouter(prefix="/api/assistant", tags=["assistant"])

VALID_TYPES = {"income", "fixed", "variable"}
MAX_AUDIO_BYTES = 1_800_000  # ~55 s de WAV mono 16 kHz; o app grava no máximo 30 s

_CORRECTION = re.compile(
    r"^(na verdade|nao\b|corrig|correcao|errei|era\b|foi\b|e\b|muda|troca|altera|"
    r"actually|no\b|it was|make it|change|fix)"
)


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


def apply_rule_correction(previous: DraftIn, base: dict[str, Any], text: str, today: date) -> Optional[dict[str, Any]]:
    """Sem IA: aplica uma correção curta ("na verdade foi 45", "foi ontem") sobre o rascunho anterior.

    Devolve ``None`` quando a mensagem parece um lançamento novo.
    """
    folded = fold(text).strip()
    short_without_item = "category" in base["missing"] and len(folded.split()) <= 6
    if not (_CORRECTION.match(folded) or short_without_item):
        return None
    result: dict[str, Any] = {
        "type": previous.type,
        "title": previous.title,
        "date": (previous.date or today).isoformat(),
        "amount": float(previous.amount) if previous.amount is not None else None,
        "category": previous.category or FALLBACK_CATEGORY[previous.type],
    }
    if base["amount"] is not None:
        result["amount"] = base["amount"]
    if base["date"] != today.isoformat() or re.search(r"\b(hoje|today)\b", folded):
        result["date"] = base["date"]
    if "category" not in base["missing"]:
        result["type"], result["category"] = base["type"], base["category"]
    result["missing"] = [
        name for name, absent in (("amount", result["amount"] is None), ("title", not result["title"])) if absent
    ]
    return result


def review_checks(
    result: dict[str, Any], text: str, today: date, lang: str, doubts: list[str] | None = None, compare_text: bool = True
) -> list[str]:
    """Conferência cruzada: o que foi extraído bate com a frase? Devolve avisos curtos para o usuário."""
    pt = lang != "en"
    checks: list[str] = []

    amount = result.get("amount")
    if amount is None:
        checks.append("Não encontrei o valor. Quanto foi?" if pt else "I couldn't find the amount. How much was it?")
    else:
        rule_amount = extract_amount(text) if compare_text else None
        if rule_amount is not None and abs(float(rule_amount) - float(amount)) > 0.009:
            checks.append(
                f"Entendi {amount:.2f}, mas a frase também cita {float(rule_amount):.2f}. Confira o valor."
                if pt
                else f"I read {amount:.2f}, but the sentence also mentions {float(rule_amount):.2f}. Check the amount."
            )
        if amount >= 10_000 and result.get("type") != "income":
            checks.append("Valor alto para um gasto. Está certo?" if pt else "That's a large expense. Is it right?")

    try:
        when = date.fromisoformat(str(result.get("date", ""))[:10])
        if when > today:
            checks.append("A data está no futuro." if pt else "The date is in the future.")
        elif (today - when).days > 60:
            checks.append("A data é de mais de 2 meses atrás." if pt else "The date is more than 2 months ago.")
    except ValueError:
        pass

    if result.get("category") == FALLBACK_CATEGORY.get(result.get("type", "variable")):
        checks.append(
            "Não reconheci a categoria; escolhi “Outros”." if pt else "I couldn't tell the category, so I picked “Other”."
        )

    for doubt in doubts or []:
        doubt = str(doubt).strip()
        if doubt and doubt not in checks:
            checks.append(doubt[:140])
    return checks[:4]


def _today(sent: Optional[date]) -> date:
    today = sent or date.today()
    # Aceita a data enviada pelo navegador (fuso local do usuário), com tolerância de 1 dia.
    return today if abs((today - date.today()).days) <= 1 else date.today()


def _previous_dict(previous: Optional[DraftIn]) -> Optional[dict[str, Any]]:
    if not previous:
        return None
    data = previous.model_dump(mode="json")
    if data.get("amount") is not None:
        data["amount"] = float(data["amount"])
    return data


def _interpret(text: str, today: date, lang: str, previous: Optional[DraftIn], ai_result: Optional[dict[str, Any]]) -> dict:
    base = parse_text(text, today).to_dict()
    if ai_result:
        result, source = merge_ai_result(base, ai_result, today)
        correction = bool(previous and ai_result.get("is_correction"))
    else:
        corrected = apply_rule_correction(previous, base, text, today) if previous else None
        result, source = corrected or base, "regras"
        correction = corrected is not None
    result["description"] = text  # descrição é obrigatória: guarda a frase original
    # Numa correção, o valor citado na frase é o novo valor; não faz sentido compará-lo com o rascunho.
    checks = review_checks(result, text, today, lang, (ai_result or {}).get("doubts"), compare_text=not correction)
    return {"data": result, "source": source, "checks": checks, "correction": correction}


@router.post("/parse")
async def parse_entry(
    payload: ParseIn,
    request: Request,
    _user: CurrentUser = Depends(rate_limit("assistant", limit=20)),
) -> dict:
    today = _today(payload.today)
    ai: GeminiClient = request.app.state.ai
    previous = _previous_dict(payload.previous)
    ai_result = await ai.parse_transaction(payload.text, today, payload.lang, previous) if ai.enabled else None
    return _interpret(payload.text, today, payload.lang, payload.previous, ai_result)


def _decode_audio(raw: str) -> bytes:
    raw = raw.split(",", 1)[1] if raw.startswith("data:") else raw
    try:
        data = base64.b64decode(raw, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=422, detail="Áudio inválido. Grave de novo.") from None
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Áudio longo demais (máx. 30 segundos).")
    if not (data[:4] == b"RIFF" and data[8:12] == b"WAVE"):
        raise HTTPException(status_code=422, detail="O arquivo enviado não é um áudio WAV válido.")
    return data


@router.post("/voice")
async def parse_voice(
    payload: VoiceIn,
    request: Request,
    _user: CurrentUser = Depends(rate_limit("assistant", limit=20)),
) -> dict:
    """Áudio gravado no app → transcrição + lançamento.

    Não depende do reconhecimento de voz do navegador (Web Speech API), que exige
    conexão com o serviço do Google e falha com "network" no Brave, Opera, Edge e
    em redes que bloqueiam esse serviço.
    """
    audio = _decode_audio(payload.audio)
    ai: GeminiClient = request.app.state.ai
    if not ai.enabled:
        raise HTTPException(
            status_code=503,
            detail="A transcrição de áudio usa IA, que não está configurada neste servidor (GEMINI_API_KEY).",
        )
    today = _today(payload.today)
    ai_result = await ai.parse_audio(audio, payload.mime_type, today, payload.lang, _previous_dict(payload.previous))
    if ai_result is None:
        raise HTTPException(status_code=502, detail="Não consegui entender o áudio agora. Tente de novo ou escreva.")
    transcript = " ".join(str(ai_result.get("transcript", "")).split())[:500]
    if not transcript:
        raise HTTPException(status_code=422, detail="Não ouvi nenhuma fala no áudio. Fale mais perto do microfone.")
    return {**_interpret(transcript, today, payload.lang, payload.previous, ai_result), "transcript": transcript}
