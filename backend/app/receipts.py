"""Notas fiscais: validação da leitura da IA, conferência de totais e rateio por categoria.

A IA só transcreve e sugere categorias. Quem decide os números é este módulo:
valores inválidos são descartados, categorias desconhecidas caem nas regras
locais e o total é sempre recalculado a partir dos itens.
"""

from __future__ import annotations

from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Optional

from .categories import match_category
from .finance import ZERO
from .parser import classify, to_decimal

MAX_ITEMS = 150
MAX_AMOUNT = Decimal("10000000")
# Diferença tolerada entre a soma dos itens e o total impresso (arredondamentos do cupom).
TOTAL_TOLERANCE = Decimal("0.05")
CENT = Decimal("0.01")
RECEIPT_TYPE = "variable"  # compras de nota entram como gasto do dia a dia


def _money(value: Any) -> Optional[Decimal]:
    if value is None or isinstance(value, bool):
        return None
    parsed = to_decimal(str(value).replace(",", "."))
    if parsed is None or parsed <= 0 or parsed >= MAX_AMOUNT:
        return None
    return parsed.quantize(CENT, rounding=ROUND_HALF_UP)


def item_category(description: str, suggested: Any) -> str:
    """Categoria sugerida pela IA, se válida; senão a das regras locais; senão 'Outros'."""
    category = match_category(RECEIPT_TYPE, str(suggested or ""))
    if category:
        return category
    tx_type, rule_category, _ = classify(description)
    return rule_category if tx_type == RECEIPT_TYPE and rule_category else "Outros"


def _quantity(value: Any) -> Optional[float]:
    try:
        qty = round(float(value), 3)
    except (TypeError, ValueError):
        return None
    return qty if 0 < qty < 10_000 else None


def totals_by_category(items: list[dict[str, Any]], discount: Decimal = ZERO) -> list[dict[str, Any]]:
    """Soma os itens por categoria e rateia o desconto geral proporcionalmente.

    O resultado fecha exatamente em (soma dos itens - desconto): a sobra de
    centavos do rateio fica com a maior categoria. Ordem: maior valor primeiro.
    """
    sums: dict[str, Decimal] = {}
    counts: dict[str, int] = {}
    for item in items:
        amount = Decimal(str(item["amount"]))
        sums[item["category"]] = sums.get(item["category"], ZERO) + amount
        counts[item["category"]] = counts.get(item["category"], 0) + 1
    gross = sum(sums.values(), ZERO)
    if gross <= 0:
        return []
    ordered = sorted(sums.items(), key=lambda kv: kv[1], reverse=True)
    shares = [(cat, (value - discount * value / gross).quantize(CENT, rounding=ROUND_HALF_UP)) for cat, value in ordered]
    # Categoria que zerou no arredondamento (centavos com desconto grande) é absorvida pela maior.
    for cat, value in shares[1:]:
        if value <= 0:
            counts[shares[0][0]] += counts.pop(cat)
    shares = [shares[0]] + [(cat, value) for cat, value in shares[1:] if value > 0]
    leftover = (gross - discount) - sum((v for _, v in shares), ZERO)
    shares[0] = (shares[0][0], shares[0][1] + leftover)
    return [{"category": cat, "amount": float(value), "items": counts[cat]} for cat, value in shares]


def normalize_scan(ai: dict[str, Any], today: date) -> dict[str, Any]:
    """Valida a leitura da IA e devolve o rascunho que o usuário vai revisar."""
    items: list[dict[str, Any]] = []
    for raw in ai.get("items") or []:
        if len(items) >= MAX_ITEMS or not isinstance(raw, dict):
            break
        text = raw.get("description")
        description = " ".join(text.split())[:80] if isinstance(text, str) else ""
        amount = _money(raw.get("amount"))
        if not description or amount is None:
            continue  # linha ilegível: melhor faltar do que inventar
        items.append(
            {
                "description": description,
                "quantity": _quantity(raw.get("quantity")),
                "amount": float(amount),
                "category": item_category(description, raw.get("category")),
            }
        )

    purchase_date, date_read = today, False
    try:
        parsed = date.fromisoformat(str(ai.get("date") or "")[:10])
        if parsed <= today and (today - parsed).days <= 400:
            purchase_date, date_read = parsed, True
    except ValueError:
        pass

    store_raw = ai.get("store_name")
    store = (" ".join(store_raw.split())[:60] or None) if isinstance(store_raw, str) else None
    items_total = sum((Decimal(str(i["amount"])) for i in items), ZERO)
    discount = _money(ai.get("discount")) or ZERO
    if discount >= items_total:
        discount = ZERO  # desconto maior que a compra é erro de leitura
    total = items_total - discount
    printed_total = _money(ai.get("total"))

    warnings: list[str] = []
    if printed_total is not None and abs(printed_total - total) > TOTAL_TOLERANCE:
        warnings.append("total_mismatch")
    if not date_read:
        warnings.append("date_missing")

    return {
        "store_name": store,
        "date": purchase_date.isoformat(),
        "items": items,
        "items_total": float(items_total),
        "discount": float(discount),
        "total": float(total),
        "printed_total": float(printed_total) if printed_total is not None else None,
        "by_category": totals_by_category(items, discount),
        "warnings": warnings,
    }


def _summary(descriptions: list[str], limit: int = 500) -> str:
    text = "Nota fiscal: " + ", ".join(descriptions)
    return text if len(text) <= limit else text[: limit - 1].rstrip(", ") + "…"


def transaction_rows(store: Optional[str], purchase_date: date, items: list[dict[str, Any]], discount: Decimal) -> list[dict[str, Any]]:
    """Um lançamento de gasto variável por categoria, com os itens na descrição."""
    name = store or "Nota fiscal"
    groups = totals_by_category(items, discount)
    kept = {g["category"] for g in groups}
    rows = []
    for index, group in enumerate(groups):
        descriptions = [
            i["description"]
            for i in items
            if i["category"] == group["category"] or (index == 0 and i["category"] not in kept)
        ]
        title = name if len(groups) == 1 else f"{name} · {group['category']}"
        rows.append(
            {
                "type": RECEIPT_TYPE,
                "title": title[:80],
                "date": purchase_date,
                "description": _summary(descriptions),
                "amount": Decimal(str(group["amount"])),
                "category": group["category"],
                "paid": False,
            }
        )
    return rows
