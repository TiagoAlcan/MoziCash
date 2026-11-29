"""Nota fiscal por foto: validação da leitura da IA, rateio por categoria e rotas."""

import base64
from datetime import date
from decimal import Decimal

import pytest

from backend.app.receipts import normalize_scan, totals_by_category, transaction_rows

TODAY = date(2026, 11, 20)
JPEG = base64.b64encode(b"\xff\xd8\xff\xe0" + b"\x00" * 200).decode()


def _ai(**overrides):
    data = {
        "is_receipt": True,
        "store_name": "  Mercado   Bom Preço ",
        "date": "2026-11-18",
        "items": [
            {"description": "Arroz 5kg", "quantity": 1, "amount": 28.9, "category": "Supermercado"},
            {"description": "Dipirona 500mg", "quantity": 1, "amount": 12.5, "category": "farmacia & saude"},
            {"description": "Cerveja lata", "quantity": 6, "amount": 23.94, "category": "Lazer"},
        ],
        "discount": None,
        "total": 65.34,
    }
    data.update(overrides)
    return data


# ---------------------------------------------------------------- domínio


def test_normalize_keeps_valid_items_and_matches_totals():
    draft = normalize_scan(_ai(), TODAY)
    assert draft["store_name"] == "Mercado Bom Preço"
    assert draft["date"] == "2026-11-18"
    assert [i["category"] for i in draft["items"]] == ["Supermercado", "Farmácia & saúde", "Lazer"]
    assert draft["total"] == pytest.approx(65.34)
    assert draft["warnings"] == []
    assert sum(g["amount"] for g in draft["by_category"]) == pytest.approx(65.34)


def test_normalize_drops_unreadable_lines_instead_of_inventing():
    items = [
        {"description": "Leite", "amount": None, "category": "Supermercado"},
        {"description": "", "amount": 5, "category": "Supermercado"},
        {"description": "Pão", "amount": -3, "category": "Supermercado"},
        {"description": "Café 500g", "amount": "17,90", "category": "Supermercado"},
    ]
    draft = normalize_scan(_ai(items=items, total=None), TODAY)
    assert [i["description"] for i in draft["items"]] == ["Café 500g"]
    assert draft["items"][0]["amount"] == 17.9


def test_unknown_category_falls_back_to_local_rules_then_outros():
    items = [
        {"description": "Remédio para gripe", "amount": 20, "category": "Medicamentos"},
        {"description": "Parafuso", "amount": 3, "category": "Ferragens"},
    ]
    draft = normalize_scan(_ai(items=items, total=None), TODAY)
    assert [i["category"] for i in draft["items"]] == ["Farmácia & saúde", "Outros"]


def test_total_mismatch_and_missing_date_are_flagged():
    draft = normalize_scan(_ai(total=99.99, date=None), TODAY)
    assert set(draft["warnings"]) == {"total_mismatch", "date_missing"}
    assert draft["date"] == TODAY.isoformat()


def test_future_date_is_not_trusted():
    draft = normalize_scan(_ai(date="2027-01-01"), TODAY)
    assert draft["date"] == TODAY.isoformat()
    assert "date_missing" in draft["warnings"]


def test_discount_bigger_than_purchase_is_ignored():
    draft = normalize_scan(_ai(discount=500, total=None), TODAY)
    assert draft["discount"] == 0


def test_discount_is_split_proportionally_and_closes_to_the_cent():
    items = [
        {"description": "a", "amount": 10.00, "category": "Supermercado"},
        {"description": "b", "amount": 10.00, "category": "Lazer"},
        {"description": "c", "amount": 10.00, "category": "Compras"},
    ]
    groups = totals_by_category(items, Decimal("1.00"))
    assert sum(Decimal(str(g["amount"])) for g in groups) == Decimal("29.00")
    assert sorted(g["amount"] for g in groups) == [9.66, 9.67, 9.67]


def test_category_rounded_to_zero_is_absorbed_by_the_largest():
    items = [
        {"description": "TV", "amount": 100.00, "category": "Compras"},
        {"description": "Bala", "amount": 0.01, "category": "Supermercado"},
    ]
    groups = totals_by_category(items, Decimal("60.00"))
    assert groups == [{"category": "Compras", "amount": 40.01, "items": 2}]
    rows = transaction_rows("Loja", TODAY, items, Decimal("60.00"))
    assert len(rows) == 1 and "Bala" in rows[0]["description"]


def test_transaction_rows_one_per_category():
    items = normalize_scan(_ai(), TODAY)["items"]
    rows = transaction_rows("Mercado X", TODAY, items, Decimal("0"))
    assert [r["title"] for r in rows] == ["Mercado X · Supermercado", "Mercado X · Lazer", "Mercado X · Farmácia & saúde"]
    assert all(r["type"] == "variable" for r in rows)
    assert rows[0]["description"] == "Nota fiscal: Arroz 5kg"


def test_single_category_uses_store_name_and_truncates_description():
    items = [{"description": f"Produto número {n}", "amount": 1, "category": "Supermercado"} for n in range(60)]
    [row] = transaction_rows(None, TODAY, items, Decimal("0"))
    assert row["title"] == "Nota fiscal"
    assert len(row["description"]) <= 500 and row["description"].endswith("…")


# ---------------------------------------------------------------- rotas


class FakeAI:
    enabled = True

    def __init__(self, result):
        self.result = result
        self.calls = []

    async def read_receipt(self, image, mime_type, today, lang):
        self.calls.append((image[:3], mime_type, lang))
        return self.result


def _scan(client, image=JPEG, mime="image/jpeg"):
    return client.post("/api/receipts/scan", json={"image": image, "mime_type": mime, "today": TODAY.isoformat()})


def test_scan_without_ai_explains_why(client):
    res = _scan(client)
    assert res.status_code == 503
    assert "GEMINI_API_KEY" in res.json()["detail"]


def test_scan_returns_reviewable_draft(client):
    client.app.state.ai = FakeAI(_ai())
    res = _scan(client, image=f"data:image/jpeg;base64,{JPEG}")
    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "ia"
    assert len(body["data"]["items"]) == 3
    assert client.app.state.ai.calls == [(b"\xff\xd8\xff", "image/jpeg", "pt")]


def test_scan_rejects_file_that_is_not_the_declared_image(client):
    client.app.state.ai = FakeAI(_ai())
    fake = base64.b64encode(b"%PDF-1.7" + b"\x00" * 200).decode()
    assert _scan(client, image=fake).status_code == 422
    assert _scan(client, image="!" * 200).status_code == 422
    assert client.app.state.ai.calls == []


def test_scan_of_non_receipt_photo(client):
    client.app.state.ai = FakeAI({"is_receipt": False, "items": []})
    res = _scan(client)
    assert res.status_code == 422
    assert "nota" in res.json()["detail"].lower()


def test_scan_when_ai_fails(client):
    client.app.state.ai = FakeAI(None)
    assert _scan(client).status_code == 502


def _receipt_payload(**overrides):
    payload = {
        "store_name": "Mercado X",
        "date": "2026-11-18",
        "discount": 2.0,
        "printed_total": 63.34,
        "items": [
            {"description": "Arroz 5kg", "quantity": 1, "amount": 28.9, "category": "Supermercado"},
            {"description": "Feijão 1kg", "quantity": 2, "amount": 15.0, "category": "Supermercado"},
            {"description": "Dipirona", "amount": 12.5, "category": "Farmácia & saúde"},
            {"description": "Cerveja", "quantity": 6, "amount": 8.94, "category": "Lazer"},
        ],
    }
    payload.update(overrides)
    return payload


def test_save_creates_receipt_items_and_one_entry_per_category(client, fake_db):
    res = client.post("/api/receipts", json=_receipt_payload())
    assert res.status_code == 201
    body = res.json()

    receipt = body["receipt"]
    assert receipt["total_amount"] == pytest.approx(63.34)
    assert receipt["item_count"] == 4
    assert len(fake_db.tables["receipt_items"]) == 4

    txs = body["transactions"]
    assert {t["category"] for t in txs} == {"Supermercado", "Farmácia & saúde", "Lazer"}
    assert all(t["receipt_id"] == receipt["id"] and t["type"] == "variable" for t in txs)
    assert sum(t["amount"] for t in txs) == pytest.approx(63.34)

    summary = client.get("/api/summary", params={"month": "2026-11"}).json()
    assert summary["total_variable"] == pytest.approx(63.34)


def test_save_warns_when_receipt_crosses_a_limit(client):
    client.put("/api/budgets", json={"category": "Supermercado", "limit_amount": 40})
    alert = client.post("/api/receipts", json=_receipt_payload()).json()["budget_alert"]
    assert alert["category"] == "Supermercado" and alert["status"] == "exceeded"


def test_save_validates_categories_and_discount(client):
    bad_category = _receipt_payload(items=[{"description": "Aluguel", "amount": 10, "category": "Moradia"}])
    assert client.post("/api/receipts", json=bad_category).status_code == 422
    assert client.post("/api/receipts", json=_receipt_payload(discount=1000)).status_code == 422
    assert client.post("/api/receipts", json=_receipt_payload(items=[])).status_code == 422


def test_save_rolls_back_when_entries_fail(client, fake_db):
    fake_db.fail_on_insert = "transactions"
    assert client.post("/api/receipts", json=_receipt_payload()).status_code == 400
    assert fake_db.tables["receipts"] == []
    assert fake_db.tables["receipt_items"] == []


def test_get_and_delete_receipt_cascades_to_entries(client, fake_db):
    receipt_id = client.post("/api/receipts", json=_receipt_payload()).json()["receipt"]["id"]

    detail = client.get(f"/api/receipts/{receipt_id}").json()
    assert [i["description"] for i in detail["items"]] == ["Arroz 5kg", "Feijão 1kg", "Dipirona", "Cerveja"]

    assert client.delete(f"/api/receipts/{receipt_id}").status_code == 204
    assert fake_db.tables["transactions"] == [] and fake_db.tables["receipt_items"] == []
    assert client.get(f"/api/receipts/{receipt_id}").status_code == 404
