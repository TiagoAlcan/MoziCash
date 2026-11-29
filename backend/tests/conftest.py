"""Infra de testes: banco em memória que imita o PostgREST/Supabase."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.app import deps
from backend.app.db import DatabaseError, _jsonable
from backend.app.main import create_app

USER_ID = "00000000-0000-0000-0000-000000000001"


def _matches(row: dict, params) -> bool:
    for key, expr in params:
        if key in ("select", "order", "on_conflict"):
            continue
        op, _, raw = expr.partition(".")
        value = raw  # como no PostgREST, o valor de eq./gte./lt. é literal
        current = row.get(key)
        current_s = "" if current is None else str(current).lower() if isinstance(current, bool) else str(current)
        if op == "eq" and current_s != value:
            return False
        if op == "gte" and not current_s >= value:
            return False
        if op == "lt" and not current_s < value:
            return False
    return True


class FakeDatabase:
    def __init__(self) -> None:
        self.tables: dict[str, list[dict]] = {
            "transactions": [],
            "recurring_items": [],
            "budgets": [],
            "user_settings": [],
            "receipts": [],
            "receipt_items": [],
        }
        self.fail_on_insert: str | None = None  # simula erro do banco ao gravar nesta tabela

    def _normalize(self, table: str, row: dict) -> dict:
        row = json.loads(json.dumps(_jsonable(row)))
        for key in ("amount", "limit_amount", "total_amount", "discount", "printed_total", "quantity"):
            if key in row and row[key] is not None:
                row[key] = float(row[key])
        if table in ("transactions", "recurring_items", "receipts", "receipt_items"):
            row.setdefault("id", str(uuid.uuid4()))
            row.setdefault("created_at", datetime.now(timezone.utc).isoformat())
        if table == "transactions":
            row.setdefault("paid", False)
            row.setdefault("recurring_id", None)
            row.setdefault("receipt_id", None)
        return row

    async def select(self, table: str, params=()) -> list[dict]:
        rows = [dict(r) for r in self.tables[table] if _matches(r, params)]
        order = dict(params).get("order")
        if order and order.startswith("date.desc"):
            rows.sort(key=lambda r: (r["date"], r.get("created_at", "")), reverse=True)
        if order == "position.asc":
            rows.sort(key=lambda r: r["position"])
        return rows

    async def insert(self, table: str, rows) -> list[dict]:
        if table == self.fail_on_insert:
            raise DatabaseError(400, "Dados inválidos para salvar.")
        rows = rows if isinstance(rows, list) else [rows]
        out = []
        for row in rows:
            row = self._normalize(table, row)
            if table == "transactions" and row.get("recurring_id"):
                for existing in self.tables[table]:
                    if existing.get("recurring_id") == row["recurring_id"] and existing["date"][:7] == row["date"][:7]:
                        raise DatabaseError(409, "duplicate key value violates unique constraint")
            self.tables[table].append(row)
            out.append(dict(row))
        return out

    async def upsert(self, table: str, rows, on_conflict: str) -> list[dict]:
        rows = rows if isinstance(rows, list) else [rows]
        keys = on_conflict.split(",")
        out = []
        for row in rows:
            row = self._normalize(table, row)
            for existing in self.tables[table]:
                if all(existing.get(k) == row.get(k) for k in keys):
                    existing.update(row)
                    out.append(dict(existing))
                    break
            else:
                self.tables[table].append(row)
                out.append(dict(row))
        return out

    async def update(self, table: str, params, values: dict) -> list[dict]:
        values = self._normalize("_", values)
        out = []
        for row in self.tables[table]:
            if _matches(row, params):
                row.update(values)
                out.append(dict(row))
        return out

    async def delete(self, table: str, params) -> list[dict]:
        keep, removed = [], []
        for row in self.tables[table]:
            (removed if _matches(row, params) else keep).append(row)
        self.tables[table] = keep
        if table == "recurring_items":
            ids = {r["id"] for r in removed}
            for tx in self.tables["transactions"]:
                if tx.get("recurring_id") in ids:
                    tx["recurring_id"] = None
        if table == "receipts":  # on delete cascade
            ids = {r["id"] for r in removed}
            for child in ("transactions", "receipt_items"):
                self.tables[child] = [r for r in self.tables[child] if r.get("receipt_id") not in ids]
        return removed


@pytest.fixture
def fake_db() -> FakeDatabase:
    return FakeDatabase()


@pytest.fixture
def client(fake_db: FakeDatabase, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    deps.get_settings.cache_clear()
    app = create_app()
    user = deps.CurrentUser(id=USER_ID, email="teste@exemplo.com", token="token")
    app.dependency_overrides[deps.get_current_user] = lambda: user
    app.dependency_overrides[deps.get_db] = lambda: fake_db
    with TestClient(app) as test_client:
        yield test_client
