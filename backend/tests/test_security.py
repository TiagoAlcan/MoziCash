"""Testes das proteções de segurança (revisão OWASP Top 10)."""

import csv
import io

import httpx
import pytest

from backend.app import deps
from backend.app.db import DatabaseError, SupabaseDatabase
from backend.app.exporting import to_csv


# A01/A10 — IDs inválidos são recusados antes de chegar ao banco.
@pytest.mark.parametrize(
    "method,path",
    [
        ("delete", "/api/transactions/abc"),
        ("patch", "/api/transactions/1%20or%201=1/paid"),
        ("delete", "/api/recurring/not-a-uuid"),
    ],
)
def test_ids_that_are_not_uuid_are_rejected(client, method, path):
    kwargs = {"json": {"paid": True}} if method == "patch" else {}
    response = getattr(client, method)(path, **kwargs)
    assert response.status_code == 422


def test_confirm_recurring_rejects_non_uuid_ids(client):
    response = client.post("/api/recurring/confirm", json={"month": "2026-02", "items": [{"id": "x"}]})
    assert response.status_code == 422


# A05 — CSV injection: texto do usuário nunca vira fórmula na planilha.
def test_csv_neutralizes_formulas():
    rows = [
        {"type": "variable", "title": '=HYPERLINK("http://evil","x")', "date": "2026-11-02", "amount": 1,
         "category": "Lazer", "description": "+cmd|' /C calc'!A0"},
        {"type": "variable", "title": "@SUM(A1)", "date": "2026-11-03", "amount": 1,
         "category": "Lazer", "description": "-2+3"},
        {"type": "variable", "title": "Almoço", "date": "2026-11-04", "amount": 1,
         "category": "Lazer", "description": "normal"},
    ]
    parsed = list(csv.reader(io.StringIO(to_csv(rows, "pt").lstrip("﻿")), delimiter=";"))
    cells = [c for row in parsed[1:] for c in row[2:5]]
    assert not any(c.startswith(("=", "+", "-", "@")) for c in cells)
    assert parsed[1][3] == "'=HYPERLINK(\"http://evil\",\"x\")"
    assert parsed[3][3] == "Almoço"


# A02/A10 — erro do banco não expõe detalhes internos ao cliente.
@pytest.mark.anyio
async def test_database_errors_are_generic():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            400,
            json={"code": "22P02", "message": 'invalid input syntax for type uuid: "x" at table transactions_secret'},
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        db = SupabaseDatabase(http, "https://example.supabase.co", "anon", "token")
        with pytest.raises(DatabaseError) as info:
            await db.select("transactions")
    assert info.value.status_code == 400
    assert "uuid" not in info.value.message and "transactions_secret" not in info.value.message


# A06 — limite de chamadas por usuário nas rotas caras.
def test_rate_limit_blocks_after_limit(client, monkeypatch):
    deps._HITS.clear()
    for _ in range(20):
        assert client.post("/api/assistant/parse", json={"text": "almoço 30 reais"}).status_code == 200
    blocked = client.post("/api/assistant/parse", json={"text": "almoço 30 reais"})
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) >= 1
    deps._HITS.clear()
