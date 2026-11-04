"""Formatação de valores para textos, CSV e PDF."""

from __future__ import annotations

from datetime import date
from decimal import Decimal

SYMBOLS = {"BRL": "R$", "USD": "US$", "EUR": "€", "GBP": "£"}


def format_number(value: float | Decimal, lang: str = "pt", decimals: int = 2) -> str:
    text = f"{float(value):,.{decimals}f}"  # 1,234.56
    if lang == "pt":
        text = text.replace(",", "_").replace(".", ",").replace("_", ".")
    return text


def format_money(value: float | Decimal, currency: str = "BRL", lang: str = "pt") -> str:
    symbol = SYMBOLS.get(currency, currency)
    number = format_number(abs(float(value)), lang)
    sign = "-" if float(value) < 0 else ""
    return f"{sign}{symbol} {number}"


def format_date(value: str | date, lang: str = "pt") -> str:
    d = value if isinstance(value, date) else date.fromisoformat(str(value)[:10])
    return d.strftime("%d/%m/%Y") if lang == "pt" else d.strftime("%m/%d/%Y")


MONTH_NAMES = {
    "pt": ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro",
           "outubro", "novembro", "dezembro"],
    "en": ["January", "February", "March", "April", "May", "June", "July", "August", "September",
           "October", "November", "December"],
}


def format_month(month: str, lang: str = "pt") -> str:
    year, mon = month.split("-")
    name = MONTH_NAMES["en" if lang == "en" else "pt"][int(mon) - 1]
    return f"{name}/{year}" if lang == "pt" else f"{name} {year}"
