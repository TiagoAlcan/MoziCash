import csv
import io
from datetime import date

from backend.app.exporting import to_csv, to_pdf
from backend.app.finance import build_summary
from backend.app.insights import rule_insights, total_potential

from .test_finance import TXS

NOV = [t for t in TXS if t["date"].startswith("2026-11")]


def test_csv_ptbr_format():
    tricky = NOV + [{"type": "variable", "title": 'Bar; "do Zé"', "date": "2026-11-25", "amount": 12.3,
                     "category": "Lazer", "description": "linha1\nlinha2"}]
    content = to_csv(tricky, "pt")
    assert content.startswith("﻿")
    rows = list(csv.reader(io.StringIO(content.lstrip("﻿")), delimiter=";"))
    assert rows[0] == ["Data", "Tipo", "Categoria", "Título", "Descrição", "Valor", "Pago"]
    assert len(rows) == len(tricky) + 1
    by_title = {r[3]: r for r in rows[1:]}
    assert by_title["Salário"][5] == "6000,00"
    assert by_title["Almoço"][5] == "-45,50"
    assert by_title["Aluguel"][6] == "Sim"
    assert by_title['Bar; "do Zé"'][4] == "linha1 linha2"


def test_pdf_is_generated_with_accents_and_symbols():
    summary = build_summary(NOV, {"Lazer": 500, "__total__": 3000}, "2026-11", date(2026, 11, 15))
    hostile = NOV + [{"type": "variable", "title": "<img src=x onerror=alert(1)> €", "date": "2026-11-26",
                      "amount": 10, "category": "Lazer"}]
    pdf = to_pdf(summary, hostile, "2026-11", "EUR", "pt")
    assert pdf.startswith(b"%PDF")
    assert len(pdf) > 1000


def test_insights_are_coherent():
    summary = build_summary(NOV, {}, "2026-11", date(2026, 11, 15))
    insights = rule_insights(summary, NOV, None, "BRL", "pt")
    ids = {i["id"] for i in insights}
    assert "fixed_ok" in ids  # 30% de fixos
    assert "fixed_high" not in ids
    assert "savings_ok" in ids  # 59% de poupança
    assert all("Presente" not in i["description"] for i in insights)
    assert total_potential(insights, summary["total_expenses"]) <= summary["total_expenses"]


def test_insights_without_income():
    expenses = [t for t in NOV if t["type"] != "income"]
    summary = build_summary(expenses, {}, "2026-11", date(2026, 11, 15))
    insights = rule_insights(summary, expenses, None, "BRL", "pt")
    assert insights[0]["id"] == "no_income"


def test_insights_growth_vs_previous_month():
    previous = build_summary(
        [{"type": "variable", "title": "Mercado", "date": "2026-10-08", "amount": 300, "category": "Supermercado"}],
        {}, "2026-10", date(2026, 11, 15),
    )
    summary = build_summary(NOV, {}, "2026-11", date(2026, 11, 15))
    insights = rule_insights(summary, NOV, previous, "BRL", "pt")
    growth = next(i for i in insights if i["id"] == "growth_Supermercado")
    assert growth["potential_savings"] == 300.0
