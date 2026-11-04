"""Categorias padrão, separadas por tipo de lançamento (fonte única de verdade)."""

from __future__ import annotations

import unicodedata

CATEGORIES: dict[str, list[str]] = {
    "income": ["Salário", "Freelance", "Rendimentos", "Outros ganhos"],
    "fixed": [
        "Moradia",
        "Contas de consumo",
        "Internet & telefonia",
        "Saúde & convênio",
        "Educação",
        "Assinaturas",
        "Transporte fixo",
        "Outros fixos",
    ],
    "variable": [
        "Alimentação",
        "Supermercado",
        "Transporte & combustível",
        "Lazer",
        "Compras",
        "Farmácia & saúde",
        "Imprevistos",
        "Outros",
    ],
}

FALLBACK_CATEGORY: dict[str, str] = {
    "income": "Outros ganhos",
    "fixed": "Outros fixos",
    "variable": "Outros",
}

EXPENSE_CATEGORIES: list[str] = CATEGORIES["fixed"] + CATEGORIES["variable"]

# Chave especial na tabela budgets que representa o teto global de despesas do mês.
TOTAL_BUDGET_KEY = "__total__"


def _fold(text: str) -> str:
    normalized = unicodedata.normalize("NFKD", text)
    return "".join(c for c in normalized if not unicodedata.combining(c)).casefold().strip()


def is_valid_category(tx_type: str, category: str) -> bool:
    return category in CATEGORIES.get(tx_type, [])


def match_category(tx_type: str, category: str | None) -> str | None:
    """Categoria oficial equivalente (ignora acentos/maiúsculas) ou None se não existir para o tipo."""
    if not category:
        return None
    folded = _fold(category)
    for option in CATEGORIES.get(tx_type, []):
        if _fold(option) == folded:
            return option
    return None


def normalize_category(tx_type: str, category: str | None) -> str:
    """Categoria oficial equivalente ou a categoria 'Outros' do tipo."""
    return match_category(tx_type, category) or FALLBACK_CATEGORY.get(tx_type, "Outros")


def is_valid_budget_category(category: str) -> bool:
    return category == TOTAL_BUDGET_KEY or category in EXPENSE_CATEGORIES
