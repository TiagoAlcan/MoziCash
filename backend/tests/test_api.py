"""Testes de ponta a ponta da API com banco em memória (sem Supabase real)."""

from datetime import date

TODAY = date.today().isoformat()
MONTH = TODAY[:7]


def tx(**overrides):
    base = {
        "type": "variable",
        "title": "Almoço",
        "date": f"{MONTH}-05",
        "description": "Almoço no centro",
        "amount": 45.5,
        "category": "Alimentação",
    }
    return {**base, **overrides}


def test_health_and_meta(client):
    assert client.get("/api/health").json()["status"] == "ok"
    meta = client.get("/api/meta").json()
    assert "Lazer" in meta["categories"]["variable"]
    assert "Lazer" not in meta["categories"]["income"]


def test_create_list_update_delete(client):
    created = client.post("/api/transactions", json=tx())
    assert created.status_code == 201
    tx_id = created.json()["transaction"]["id"]

    listed = client.get(f"/api/transactions?month={MONTH}").json()
    assert [t["id"] for t in listed] == [tx_id]

    updated = client.put(f"/api/transactions/{tx_id}", json=tx(amount=50))
    assert updated.json()["transaction"]["amount"] == 50.0
    assert len(client.get(f"/api/transactions?month={MONTH}").json()) == 1

    assert client.delete(f"/api/transactions/{tx_id}").status_code == 204
    assert client.get(f"/api/transactions?month={MONTH}").json() == []


def test_required_fields_and_category_by_type(client):
    assert client.post("/api/transactions", json=tx(title="  ")).status_code == 422
    assert client.post("/api/transactions", json=tx(description="")).status_code == 422
    for bad in (0, -10, "abc", 10.123):
        assert client.post("/api/transactions", json=tx(amount=bad)).status_code == 422
    bad_category = client.post("/api/transactions", json=tx(type="income", category="Lazer"))
    assert bad_category.status_code == 422
    assert "Categoria" in bad_category.json()["detail"]


def test_months_are_isolated(client):
    client.post("/api/transactions", json=tx())
    client.post("/api/transactions", json=tx(date="2020-01-10", title="Antigo"))
    assert len(client.get(f"/api/transactions?month={MONTH}").json()) == 1
    summary = client.get(f"/api/summary?month={MONTH}&today={TODAY}").json()
    assert summary["total_variable"] == 45.5
    csv_text = client.get(f"/api/export/csv?month={MONTH}").content.decode("utf-8")
    assert "Antigo" not in csv_text


def test_two_incomes_do_not_overwrite_each_other(client):
    client.post("/api/transactions", json=tx(type="income", title="Salário", category="Salário", amount=6000))
    client.post("/api/transactions", json=tx(type="income", title="Freelance", category="Freelance", amount=1000))
    summary = client.get(f"/api/summary?month={MONTH}&today={TODAY}").json()
    assert summary["total_income"] == 7000.0


def test_recurring_flow_suggests_and_confirms_once(client):
    created = client.post(
        "/api/recurring",
        json={"type": "fixed", "title": "Aluguel", "description": "Aluguel do apê", "amount": 2000,
              "category": "Moradia", "day_of_month": 31},
    )
    assert created.status_code == 201
    client.post(
        "/api/recurring",
        json={"type": "income", "title": "Salário", "description": "Salário CLT", "amount": 6000,
              "category": "Salário", "day_of_month": 5},
    )

    pending = client.get(f"/api/recurring/pending?month=2026-02").json()
    assert {p["title"] for p in pending} == {"Aluguel", "Salário"}

    salary_id = next(p["id"] for p in pending if p["title"] == "Salário")
    result = client.post("/api/recurring/confirm", json={"month": "2026-02", "items": [{"id": salary_id, "amount": 6200}]})
    assert result.json()["created"][0]["amount"] == 6200.0

    result = client.post("/api/recurring/confirm", json={"month": "2026-02"}).json()
    assert len(result["created"]) == 1
    assert result["created"][0]["date"] == "2026-02-28"  # dia 31 ajustado ao fim de fevereiro

    again = client.post("/api/recurring/confirm", json={"month": "2026-02"}).json()
    assert again["created"] == []
    assert client.get("/api/recurring/pending?month=2026-02").json() == []
    assert len(client.get("/api/recurring/pending?month=2026-03").json()) == 2


def test_make_recurring_from_transaction(client):
    body = tx(type="fixed", title="Internet", category="Internet & telefonia", amount=100, make_recurring=True)
    res = client.post("/api/transactions", json=body).json()
    assert res["recurring"]["day_of_month"] == 5
    assert client.get(f"/api/recurring/pending?month={MONTH}").json() == []
    assert client.post("/api/transactions", json=tx(make_recurring=True)).status_code == 422  # variável não


def test_paid_toggle(client):
    tx_id = client.post("/api/transactions", json=tx(type="fixed", title="Aluguel", category="Moradia")).json()["transaction"]["id"]
    assert client.patch(f"/api/transactions/{tx_id}/paid", json={"paid": True}).json()["paid"] is True
    var_id = client.post("/api/transactions", json=tx()).json()["transaction"]["id"]
    assert client.patch(f"/api/transactions/{var_id}/paid", json={"paid": True}).status_code == 404


def test_budget_alert_when_saving(client):
    assert client.put("/api/budgets", json={"category": "Lazer", "limit_amount": 500}).status_code == 200
    assert client.put("/api/budgets", json={"category": "Salário", "limit_amount": 500}).status_code == 422
    first = client.post("/api/transactions", json=tx(category="Lazer", title="Cinema", amount=120)).json()
    assert first["budget_alert"] is None
    second = client.post("/api/transactions", json=tx(category="Lazer", title="Show", amount=260)).json()
    assert second["budget_alert"]["status"] == "warning"
    third = client.post("/api/transactions", json=tx(category="Lazer", title="Bar", amount=170)).json()
    assert third["budget_alert"]["status"] == "exceeded"
    assert third["budget_alert"]["excess"] == 50.0

    assert client.get("/api/budgets").json() == {"Lazer": 500.0}
    assert client.delete("/api/budgets/Lazer").status_code == 204
    assert client.get("/api/budgets").json() == {}


def test_parse_without_ai(client):
    res = client.post("/api/assistant/parse", json={"text": "dia 3 gastei 40 no uber", "today": TODAY}).json()
    assert res["source"] == "regras"
    assert res["data"]["amount"] == 40.0
    assert res["data"]["category"] == "Transporte & combustível"
    assert res["data"]["description"] == "dia 3 gastei 40 no uber"

    res = client.post("/api/assistant/parse", json={"text": "almocei no shopping", "today": TODAY}).json()
    assert res["data"]["amount"] is None
    assert "amount" in res["data"]["missing"]


def test_insights_and_pdf_endpoints(client):
    client.post("/api/transactions", json=tx(type="income", title="Salário", category="Salário", amount=5000))
    client.post("/api/transactions", json=tx())
    res = client.get(f"/api/insights?month={MONTH}&today={TODAY}").json()
    assert res["source"] == "regras"
    assert len(res["insights"]) >= 1
    pdf = client.get(f"/api/export/pdf?month={MONTH}")
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF")


def test_settings_roundtrip(client):
    assert client.get("/api/settings").json()["theme"] == "light"  # tema claro é o padrão
    client.put("/api/settings", json={"currency": "USD", "lang": "en", "theme": "dark"})
    saved = client.get("/api/settings").json()
    assert saved["currency"] == "USD" and saved["theme"] == "dark"


def test_delete_budget_with_special_characters(client):
    client.put("/api/budgets", json={"category": "Transporte & combustível", "limit_amount": 300})
    assert client.delete("/api/budgets/Transporte%20%26%20combust%C3%ADvel").status_code == 204
    assert client.get("/api/budgets").json() == {}
