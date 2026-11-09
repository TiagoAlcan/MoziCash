"""Dependências do FastAPI: usuário autenticado e acesso ao banco."""

from __future__ import annotations

import hashlib
import time
from collections import deque
from dataclasses import dataclass

import httpx
from fastapi import Depends, Header, HTTPException, Request

from .config import Settings, get_settings
from .db import Database, SupabaseDatabase


@dataclass(frozen=True)
class CurrentUser:
    id: str
    email: str | None
    token: str


_TOKEN_CACHE: dict[str, tuple[float, CurrentUser]] = {}
_TOKEN_TTL_SECONDS = 60


def _require_supabase(settings: Settings) -> None:
    if not settings.supabase_configured:
        raise HTTPException(
            status_code=500,
            detail="Supabase não configurado: defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.",
        )


async def get_current_user(
    request: Request,
    authorization: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> CurrentUser:
    _require_supabase(settings)
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Sessão ausente. Faça login novamente.")
    token = authorization.split(" ", 1)[1].strip()

    cache_key = hashlib.sha256(token.encode()).hexdigest()
    now = time.monotonic()
    cached = _TOKEN_CACHE.get(cache_key)
    if cached and cached[0] > now:
        return cached[1]

    http: httpx.AsyncClient = request.app.state.http
    try:
        response = await http.get(
            f"{settings.supabase_url}/auth/v1/user",
            headers={"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {token}"},
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Não foi possível validar a sessão no Supabase.") from exc

    if response.status_code != 200:
        raise HTTPException(status_code=401, detail="Sessão inválida ou expirada. Faça login novamente.")

    data = response.json()
    user = CurrentUser(id=data["id"], email=data.get("email"), token=token)
    if len(_TOKEN_CACHE) > 1000:
        _TOKEN_CACHE.clear()
    _TOKEN_CACHE[cache_key] = (now + _TOKEN_TTL_SECONDS, user)
    return user


_HITS: dict[tuple[str, str], deque[float]] = {}


def rate_limit(scope: str, limit: int, window_seconds: int = 60):
    """Limita quantas vezes cada usuário chama uma rota por janela de tempo.

    Usado nas rotas que custam caro (IA e PDF). O contador fica na memória da
    instância: barra abusos simples, mas não substitui um limite na borda
    (firewall da Vercel) quando há várias instâncias.
    """

    async def dependency(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        now = time.monotonic()
        hits = _HITS.setdefault((scope, user.id), deque())
        while hits and hits[0] <= now - window_seconds:
            hits.popleft()
        if len(hits) >= limit:
            retry = int(hits[0] + window_seconds - now) + 1
            raise HTTPException(
                status_code=429,
                detail=f"Muitas solicitações seguidas. Tente de novo em {retry} segundos.",
                headers={"Retry-After": str(retry)},
            )
        hits.append(now)
        if len(_HITS) > 5000:
            _HITS.clear()
        return user

    return dependency


async def get_db(
    request: Request,
    user: CurrentUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> Database:
    return SupabaseDatabase(request.app.state.http, settings.supabase_url, settings.supabase_anon_key, user.token)
