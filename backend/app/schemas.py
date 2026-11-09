"""Modelos de entrada (validação) da API."""

from __future__ import annotations

from datetime import date as Date
from decimal import Decimal
from typing import Annotated, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from .categories import CATEGORIES, is_valid_budget_category, is_valid_category
from .dates import parse_month

TxType = Literal["income", "fixed", "variable"]
RecurringType = Literal["income", "fixed"]

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
Money = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]
Month = Annotated[str, Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")]


def _check_category(tx_type: str, category: str) -> None:
    if not is_valid_category(tx_type, category):
        options = ", ".join(CATEGORIES[tx_type])
        raise ValueError(f"Categoria '{category}' não é válida para este tipo. Opções: {options}.")


class TransactionIn(BaseModel):
    type: TxType
    title: Title
    date: Date
    description: Description
    amount: Money
    category: str
    paid: bool = False
    # Ao criar: também cadastra um item recorrente com estes dados (apenas receita e gasto fixo).
    make_recurring: bool = False

    @model_validator(mode="after")
    def _validate(self) -> "TransactionIn":
        _check_category(self.type, self.category)
        if self.make_recurring and self.type == "variable":
            raise ValueError("Somente receitas e gastos fixos podem ser recorrentes.")
        if self.type != "fixed":
            self.paid = False
        return self


class PaidIn(BaseModel):
    paid: bool


class RecurringIn(BaseModel):
    type: RecurringType
    title: Title
    description: Description
    amount: Money
    category: str
    day_of_month: int = Field(ge=1, le=31)
    active: bool = True

    @model_validator(mode="after")
    def _validate(self) -> "RecurringIn":
        _check_category(self.type, self.category)
        return self


class ConfirmItem(BaseModel):
    id: UUID
    amount: Optional[Money] = None


class ConfirmRecurringIn(BaseModel):
    month: Month
    # Vazio = confirmar todos os pendentes do mês.
    items: list[ConfirmItem] = Field(default_factory=list)


class BudgetIn(BaseModel):
    category: str
    limit_amount: Money

    @field_validator("category")
    @classmethod
    def _valid_category(cls, value: str) -> str:
        if not is_valid_budget_category(value):
            raise ValueError("Categoria de orçamento inválida (use uma categoria de despesa ou o teto global).")
        return value


class SettingsIn(BaseModel):
    currency: Literal["BRL", "USD", "EUR", "GBP"] = "BRL"
    lang: Literal["pt", "en"] = "pt"
    theme: Literal["dark", "light"] = "dark"


class ParseIn(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    today: Optional[Date] = None
    lang: Literal["pt", "en"] = "pt"


def validate_month(month: str) -> str:
    parse_month(month)
    return month
