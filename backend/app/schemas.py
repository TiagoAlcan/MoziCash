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
    theme: Literal["dark", "light"] = "light"


class DraftIn(BaseModel):
    """Rascunho que o usuário está revisando no chat (usado para aplicar correções como "na verdade foi 45")."""

    type: Literal["income", "fixed", "variable"]
    title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    date: Optional[Date] = None
    amount: Optional[Annotated[Decimal, Field(gt=0, lt=10_000_000_000, max_digits=14, decimal_places=2)]] = None
    category: Annotated[str, StringConstraints(max_length=60)] = ""


class ParseIn(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    today: Optional[Date] = None
    lang: Literal["pt", "en"] = "pt"
    previous: Optional[DraftIn] = None


class VoiceIn(BaseModel):
    # Áudio WAV mono 16 kHz em base64, gravado no navegador (máx. ~30 s ≈ 1,3 MB em base64).
    audio: Annotated[str, StringConstraints(strip_whitespace=True, min_length=100, max_length=2_500_000)]
    mime_type: Literal["audio/wav"] = "audio/wav"
    today: Optional[Date] = None
    lang: Literal["pt", "en"] = "pt"
    previous: Optional[DraftIn] = None


ReceiptMime = Literal["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]


class ReceiptScanIn(BaseModel):
    # Foto em base64 (sem o prefixo "data:"). O app reduz a imagem antes de enviar;
    # o teto aqui (~5 MB de imagem) fica abaixo do limite de corpo da Vercel (4,5 MB) com folga de base64.
    image: Annotated[str, StringConstraints(strip_whitespace=True, min_length=100, max_length=7_000_000)]
    mime_type: ReceiptMime
    today: Optional[Date] = None
    lang: Literal["pt", "en"] = "pt"


class ReceiptItemIn(BaseModel):
    description: Title
    quantity: Optional[Annotated[Decimal, Field(gt=0, lt=10_000, max_digits=10, decimal_places=3)]] = None
    amount: Money
    category: str

    @model_validator(mode="after")
    def _validate(self) -> "ReceiptItemIn":
        _check_category("variable", self.category)
        return self


class ReceiptIn(BaseModel):
    store_name: Optional[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]] = None
    date: Date
    discount: Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)] = Decimal("0")
    printed_total: Optional[Money] = None
    items: list[ReceiptItemIn] = Field(min_length=1, max_length=150)

    @model_validator(mode="after")
    def _validate(self) -> "ReceiptIn":
        if self.discount >= sum(i.amount for i in self.items):
            raise ValueError("O desconto precisa ser menor que a soma dos itens.")
        return self


def validate_month(month: str) -> str:
    parse_month(month)
    return month
