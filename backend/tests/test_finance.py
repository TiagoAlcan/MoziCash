from datetime import date
from decimal import Decimal

from backend.app.finance import budget_status, build_summary, crossed_threshold

# Massa padrão de docs/03-criterios-de-teste.md
TXS = [
    {"type": "income", "title": "Salário", "date": "2026-11-05", "amount": 6000, "category": "Salário"},
    {"type": "income", "title": "Freelance", "date": "2026-11-18", "amount": 1000, "category": "Freelance"},
    {"type": "fixed", "title": "Aluguel", "date": "2026-11-10", "amount": 2000, "category": "Moradia", "paid": True},
    {"type": "fixed", "title": "Internet", "date": "2026-11-15", "amount": 100, "category": "Internet & telefonia"},
    {"type": "variable", "title": "Mercado", "date": "2026-11-08", "amount": 600, "category": "Supermercado"},
    {"type": "variable", "title": "Almoço", "date": "2026-11-12", "amount": 45.5, "category": "Alimentação"},
    {"type": "variable", "title": "Cinema", "date": "2026-11-20", "amount": 120, "category": "Lazer"},
    {"type": "variable", "title": "Presente", "date": "2026-10-28", "amount": 300, "category": "Compras"},
]


def test_standard_dataset_totals():
    s = build_summary(TXS, {}, "2026-11", date(2026, 11, 15))
    assert s["total_income"] == 7000.00
    assert s["total_fixed"] == 2100.00
    assert s["total_fixed_paid"] == 2000.00
    assert s["total_fixed_pending"] == 100.00
    assert s["total_variable"] == 765.50
    assert s["net_balance"] == 4134.50
    assert s["free_cash"] == 4900.00
    assert s["savings_rate"] == 59.1
    assert "Compras" not in s["category_breakdown"]  # outubro não entra
    assert s["transaction_count"] == 7


def test_daily_series_uses_real_month_length():
    s = build_summary(TXS, {}, "2026-11", date(2026, 11, 15))
    assert s["days_in_month"] == 30
    assert len(s["daily"]["expense"]) == 30
    assert s["daily"]["expense"][6] == 0  # dia 7
    assert s["daily"]["expense"][7] == 600  # dia 8
    assert s["daily"]["expense"][-1] == 2865.50
    assert s["daily"]["income"][-1] == 7000


def test_daily_average_and_projection():
    current = build_summary(TXS, {}, "2026-11", date(2026, 11, 15))
    assert current["elapsed_days"] == 15
    assert current["daily_variable_average"] == 51.03
    assert current["projected_variable"] == 1531.00
    past = build_summary(TXS, {}, "2026-11", date(2027, 1, 10))
    assert past["elapsed_days"] == 30
    assert past["projected_variable"] == 765.50


def test_negative_savings_rate_is_not_hidden():
    txs = TXS + [{"type": "variable", "title": "TV", "date": "2026-11-21", "amount": 6000, "category": "Compras"}]
    s = build_summary(txs, {}, "2026-11", date(2026, 11, 25))
    assert s["net_balance"] < 0
    assert s["savings_rate"] < 0


def test_empty_month_has_no_division_errors():
    s = build_summary([], {"Lazer": 500}, "2026-02", date(2026, 2, 10))
    assert s["savings_rate"] is None
    assert s["days_in_month"] == 28
    assert s["budget_alerts"][0]["percentage"] == 0.0  # limite sem gasto continua visível


def test_budget_alerts_bands():
    assert budget_status(Decimal("374"), Decimal("500"))[0] == "ok"
    assert budget_status(Decimal("380"), Decimal("500"))[0] == "warning"
    assert budget_status(Decimal("500"), Decimal("500"))[0] == "exceeded"
    txs = TXS + [
        {"type": "variable", "title": "Show", "date": "2026-11-22", "amount": 260, "category": "Lazer"},
        {"type": "variable", "title": "Bar", "date": "2026-11-23", "amount": 170, "category": "Lazer"},
    ]
    s = build_summary(txs, {"Lazer": 500, "__total__": 3000}, "2026-11", date(2026, 11, 25))
    lazer = next(a for a in s["budget_alerts"] if a["category"] == "Lazer")
    assert lazer["status"] == "exceeded"
    assert lazer["percentage"] == 110.0
    assert lazer["excess"] == 50.0
    assert s["total_budget"]["status"] == "exceeded"


def test_crossed_threshold():
    limit = Decimal("500")
    assert crossed_threshold(Decimal("120"), Decimal("380"), limit) == "warning"
    assert crossed_threshold(Decimal("380"), Decimal("550"), limit) == "exceeded"
    assert crossed_threshold(Decimal("380"), Decimal("390"), limit) is None


def test_money_precision():
    txs = [{"type": "variable", "title": "x", "date": "2026-11-01", "amount": 0.1, "category": "Outros"}] * 10
    assert build_summary(txs, {}, "2026-11", date(2026, 11, 2))["total_variable"] == 1.0
