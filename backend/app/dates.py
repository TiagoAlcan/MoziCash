"""Utilitários de mês de competência (formato 'AAAA-MM')."""

from __future__ import annotations

import calendar
import re
from datetime import date

_MONTH_RE = re.compile(r"^(\d{4})-(0[1-9]|1[0-2])$")


def parse_month(month: str) -> tuple[int, int]:
    match = _MONTH_RE.match(month or "")
    if not match:
        raise ValueError("Mês inválido. Use o formato AAAA-MM.")
    return int(match.group(1)), int(match.group(2))


def month_bounds(month: str) -> tuple[date, date]:
    """Primeiro dia do mês e primeiro dia do mês seguinte (intervalo semiaberto)."""
    year, mon = parse_month(month)
    start = date(year, mon, 1)
    end = date(year + 1, 1, 1) if mon == 12 else date(year, mon + 1, 1)
    return start, end


def days_in_month(month: str) -> int:
    year, mon = parse_month(month)
    return calendar.monthrange(year, mon)[1]


def month_of(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def previous_month(month: str) -> str:
    year, mon = parse_month(month)
    return f"{year - 1:04d}-12" if mon == 1 else f"{year:04d}-{mon - 1:02d}"


def date_in_month(month: str, day: int) -> date:
    """Data do dia informado no mês, limitada ao último dia (ex.: dia 31 em fevereiro → 28/29)."""
    year, mon = parse_month(month)
    return date(year, mon, min(max(day, 1), days_in_month(month)))


def elapsed_days(month: str, today: date) -> int:
    """Dias decorridos do mês em relação a 'today': mês passado = todos, mês futuro = 0."""
    current = month_of(today)
    if month < current:
        return days_in_month(month)
    if month > current:
        return 0
    return today.day
