"""Acesso ao banco Supabase via API REST (PostgREST).

Cada requisição usa o token (JWT) do usuário logado, então as regras de
Row Level Security do banco garantem que ele só veja os próprios dados.
"""

from __future__ import annotations

import logging
from decimal import Decimal
from typing import Any, Protocol, Sequence

import httpx

Params = Sequence[tuple[str, str]]

log = logging.getLogger("mozicash.db")

# Mensagens mostradas ao usuário. O detalhe técnico do banco fica só no log do servidor.
_PUBLIC_MESSAGES = {
    400: "Dados inválidos para salvar. Confira os campos e tente de novo.",
    401: "Sessão inválida ou expirada. Faça login novamente.",
    403: "Você não tem permissão para acessar este registro.",
    409: "Este registro já existe.",
    502: "O banco de dados não respondeu como esperado. Tente de novo em instantes.",
}


class DatabaseError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


class Database(Protocol):
    """Interface usada pelas rotas (permite trocar por um banco falso nos testes)."""

    async def select(self, table: str, params: Params = ()) -> list[dict[str, Any]]: ...
    async def insert(self, table: str, rows: dict | list[dict]) -> list[dict[str, Any]]: ...
    async def upsert(self, table: str, rows: dict | list[dict], on_conflict: str) -> list[dict[str, Any]]: ...
    async def update(self, table: str, params: Params, values: dict) -> list[dict[str, Any]]: ...
    async def delete(self, table: str, params: Params) -> list[dict[str, Any]]: ...


def _jsonable(value: Any) -> Any:
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, dict):
        return {k: _jsonable(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_jsonable(v) for v in value]
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


class SupabaseDatabase:
    def __init__(self, http: httpx.AsyncClient, base_url: str, anon_key: str, access_token: str):
        self._http = http
        self._base = f"{base_url}/rest/v1"
        self._headers = {
            "apikey": anon_key,
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        }

    async def _request(
        self,
        method: str,
        table: str,
        params: Params = (),
        json: Any = None,
        prefer: str | None = None,
    ) -> list[dict[str, Any]]:
        headers = dict(self._headers)
        if prefer:
            headers["Prefer"] = prefer
        try:
            response = await self._http.request(
                method,
                f"{self._base}/{table}",
                params=list(params),
                json=_jsonable(json) if json is not None else None,
                headers=headers,
            )
        except httpx.HTTPError as exc:
            log.warning("Falha de conexão com o Supabase em %s %s: %s", method, table, exc.__class__.__name__)
            raise DatabaseError(503, "Não foi possível conectar ao banco de dados. Tente de novo em instantes.") from exc

        if response.status_code >= 400:
            try:
                body = response.json()
                message = body.get("message") or body.get("hint") or response.text
                code = body.get("code")
            except ValueError:
                message, code = response.text, None
            # 23505 = violação de unicidade; 23514 = violação de CHECK
            status = 409 if code == "23505" else 400 if code in {"23514", "22P02", "23502"} else 502
            if response.status_code == 401:  # token expirado/inválido
                status = 401
            elif response.status_code == 403 or code == "42501":  # bloqueado pelo RLS
                status = 403
            log.warning("Supabase %s em %s %s (code=%s): %s", response.status_code, method, table, code, message)
            raise DatabaseError(status, _PUBLIC_MESSAGES.get(status, _PUBLIC_MESSAGES[502]))

        if not response.content:
            return []
        data = response.json()
        return data if isinstance(data, list) else [data]

    async def select(self, table: str, params: Params = ()) -> list[dict[str, Any]]:
        return await self._request("GET", table, params=[("select", "*"), *params])

    async def insert(self, table: str, rows: dict | list[dict]) -> list[dict[str, Any]]:
        return await self._request("POST", table, json=rows, prefer="return=representation")

    async def upsert(self, table: str, rows: dict | list[dict], on_conflict: str) -> list[dict[str, Any]]:
        return await self._request(
            "POST",
            table,
            params=[("on_conflict", on_conflict)],
            json=rows,
            prefer="return=representation,resolution=merge-duplicates",
        )

    async def update(self, table: str, params: Params, values: dict) -> list[dict[str, Any]]:
        return await self._request("PATCH", table, params=params, json=values, prefer="return=representation")

    async def delete(self, table: str, params: Params) -> list[dict[str, Any]]:
        return await self._request("DELETE", table, params=params, prefer="return=representation")
